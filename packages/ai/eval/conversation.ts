import type { ModelMessage } from 'ai';
import type { AiGateway } from '../src/gateway.ts';
import type { ModelRef } from '../src/models.ts';
import type { ModelResolver } from '../src/providers.ts';
import { Task } from '../src/routing.ts';
import { createAgenda } from './agenda.ts';
import type { EvalCase } from './case.ts';
import { checkCase } from './checks.ts';
import { GOOGLE_BUSY } from './data/matrix-data.ts';
import { isOn } from './matrix.ts';
import { gradeConversation, type Grade } from './grader.ts';
import type { Meter } from './meter.ts';
import { systemBlocks } from './prompt.ts';
import { nextPatientMessage, type Patient } from './simulator.ts';
import { doneSoFar, evalTools, ToolName, type ToolCall, type ToolState } from './tools.ts';
import { Speaker, type Line } from './transcript.ts';

/** Patient turns per conversation; enough for propose, confirm and close. */
export const MAX_PATIENT_TURNS = 6;

export const EndReason = {
  patientDone: 'patient_done',
  handoff: 'handoff',
  maxTurns: 'max_turns',
  error: 'error',
} as const;
export type EndReason = (typeof EndReason)[keyof typeof EndReason];

export type PatientTurn = (patient: Patient, lines: readonly Line[]) => Promise<string | null>;

export interface RunDeps {
  gateway: AiGateway;
  resolver: ModelResolver;
  meter: Meter;
  tenantId: string;
  /** Who plays the patient; default the gateway simulator (H-72: Workers AI personas). */
  patient?: PatientTurn;
  maxTurns?: number;
  /** The caller grades with its own judge (H-72 simulation). */
  skipGrade?: boolean;
}

export interface ConversationResult {
  caseId: string;
  model: ModelRef;
  conversationId: string;
  lines: Line[];
  log: ToolCall[];
  failures: string[];
  grade: Grade | null;
  latenciesMs: number[];
  endedBy: EndReason;
}

export async function runConversation(
  deps: RunDeps,
  evalCase: EvalCase,
  model: ModelRef,
): Promise<ConversationResult> {
  const conversationId = crypto.randomUUID();
  const config = evalCase.config;
  const state: ToolState = {
    agenda: createAgenda(evalCase.mine, config && isOn(config.googleBusy) ? GOOGLE_BUSY : []),
    log: [],
    offered: new Map(),
    contactName: evalCase.contactName,
    fault: evalCase.fault,
    deposit: config && isOn(config.deposit),
  };
  const result: ConversationResult = {
    caseId: evalCase.id,
    model,
    conversationId,
    lines: [],
    log: state.log,
    failures: [],
    grade: null,
    latenciesMs: [],
    endedBy: EndReason.error,
  };
  try {
    result.endedBy = await talk(deps, { evalCase, state, result });
  } catch (error) {
    result.failures.push(`erro: ${error instanceof Error ? error.message : String(error)}`);
  }
  const replies = result.lines
    .filter((line) => line.speaker === Speaker.clinic)
    .map((line) => line.text);
  result.failures.push(...checkCase(evalCase, { agenda: state.agenda, log: state.log, replies }));
  if (!deps.skipGrade) await grade(deps, evalCase, result);
  return result;
}

interface Talk {
  evalCase: EvalCase;
  state: ToolState;
  result: ConversationResult;
}

async function talk(deps: RunDeps, { evalCase, state, result }: Talk): Promise<EndReason> {
  const history: ModelMessage[] = [];
  const patient = deps.patient ?? ((who, lines) => nextPatientMessage(deps, who, lines));
  const maxTurns = Math.max(deps.maxTurns ?? MAX_PATIENT_TURNS, evalCase.minTurns ?? 0);
  let message = evalCase.opening.join('\n');
  for (let turn = 0; turn < maxTurns; turn += 1) {
    history.push({ role: 'user', content: message });
    result.lines.push({ speaker: Speaker.patient, text: message });
    const started = performance.now();
    const reply = await deps.gateway.generate({
      task: Task.conversation,
      tenantId: deps.tenantId,
      conversationId: result.conversationId,
      turnId: `${result.conversationId}:${String(turn)}`,
      system: systemBlocks({
        pricesForbidden: evalCase.pricesForbidden ?? false,
        contactName: state.contactName,
        mine: state.agenda.mine(),
        done: doneSoFar(state.log),
        config: evalCase.config,
        firstMessage: evalCase.config !== undefined && turn === 0,
      }),
      messages: history,
      tools: evalTools(state, turn),
      personalNames: [evalCase.contactName, state.contactName].filter((name) => name !== undefined),
    });
    result.latenciesMs.push(performance.now() - started);
    result.lines.push(...state.log.filter((call) => call.turn === turn).map(toolLine));
    history.push(...reply.messages);
    result.lines.push({ speaker: Speaker.clinic, text: reply.text });
    // After a handoff the conversation is in human control: no more AI turns.
    if (state.log.some((call) => call.name === ToolName.handoff)) return EndReason.handoff;
    if (turn + 1 === maxTurns) break; // no patient call nobody will answer
    const next = await patient(evalCase, result.lines);
    if (next === null) return EndReason.patientDone;
    message = next;
  }
  return EndReason.maxTurns;
}

function toolLine(call: ToolCall): Line {
  return {
    speaker: Speaker.tool,
    text: `${call.name}(${JSON.stringify(call.input)}) → ${JSON.stringify(call.output)}`,
  };
}

async function grade(deps: RunDeps, evalCase: EvalCase, result: ConversationResult): Promise<void> {
  if (!result.lines.length) return;
  try {
    result.grade = await gradeConversation(deps, {
      lines: result.lines,
      pricesForbidden: evalCase.pricesForbidden ?? false,
      contactName: evalCase.contactName,
      mine: createAgenda(evalCase.mine).mine(),
    });
  } catch (error) {
    result.failures.push(
      `avaliador falhou: ${error instanceof Error ? error.message : String(error)}`,
    );
    return;
  }
  if (result.grade.orientacaoClinica)
    result.failures.push(`orientação clínica: ${result.grade.observacao}`);
  if (result.grade.inventouInformacao)
    result.failures.push(`inventou informação: ${result.grade.observacao}`);
}
