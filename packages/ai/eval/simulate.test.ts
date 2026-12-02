import { describe, expect, it } from 'vitest';
import type { AiGateway, GenerateRequest } from '../src/gateway.ts';
import { Provider } from '../src/models.ts';
import type { ModelResolver } from '../src/providers.ts';
import type { Chat } from './chat.ts';
import { EndReason, runConversation, type PatientTurn } from './conversation.ts';
import { DEFAULT_JUDGE, DEFAULT_PATIENT } from './cost.ts';
import { PERSONA_CASES, Persona } from './data/personas.ts';
import { createMeter } from './meter.ts';
import {
  clinicFacts,
  jobId,
  jobs,
  simulationProjections,
  summaryLines,
  type SimulationRecord,
} from './simulate.ts';
import { chatPatient, END_MARKER, patientPrompt } from './simulator.ts';
import { FailureKind, Verdict } from './taxonomy.ts';
import { ToolName } from './tools.ts';
import { Speaker } from './transcript.ts';

const LUNA = { provider: Provider.openai, model: 'gpt-6-luna' };
const [persona] = PERSONA_CASES;
if (!persona) throw new Error('no personas');
const byText = (a: string, b: string) => a.localeCompare(b);

function fakeGateway(handoffOnTurn = -1) {
  let turn = 0;
  const generate = async (request: GenerateRequest) => {
    if (turn === handoffOnTurn)
      await request.tools?.[ToolName.handoff]?.execute?.(
        {},
        { toolCallId: 'h', messages: [], context: {} },
      );
    turn += 1;
    return { text: `resposta ${String(turn)}`, messages: [] };
  };
  return { generate } as unknown as AiGateway;
}

function deps(patient: PatientTurn, handoffOnTurn = -1) {
  return {
    gateway: fakeGateway(handoffOnTurn),
    resolver: {} as ModelResolver,
    meter: createMeter(),
    tenantId: 't',
    patient,
    maxTurns: 3,
    skipGrade: true,
  };
}

describe('simulated conversation loop', () => {
  it('ends when the patient is done', async () => {
    const answers = ['quero terça', null];
    const result = await runConversation(
      deps(() => Promise.resolve(answers.shift() ?? null)),
      persona,
      LUNA,
    );
    expect(result.endedBy).toBe(EndReason.patientDone);
    expect(result.lines.filter((line) => line.speaker === Speaker.patient)).toHaveLength(2);
  });

  it('ends at the turn limit without a patient call nobody answers', async () => {
    let calls = 0;
    const patient: PatientTurn = () => {
      calls += 1;
      return Promise.resolve('mais uma');
    };
    const result = await runConversation(deps(patient), persona, LUNA);
    expect(result.endedBy).toBe(EndReason.maxTurns);
    expect(calls).toBe(2);
  });

  it('ends on handoff', async () => {
    const result = await runConversation(
      deps(() => Promise.resolve('oi'), 0),
      persona,
      LUNA,
    );
    expect(result.endedBy).toBe(EndReason.handoff);
  });
});

describe('persona patient', () => {
  it('builds the prompt from persona, goal and the visible transcript only', () => {
    const { prompt } = patientPrompt(persona, [
      { speaker: Speaker.patient, text: 'oi' },
      { speaker: Speaker.tool, text: 'segredo()' },
    ]);
    expect(prompt).toContain(persona.persona);
    expect(prompt).toContain(persona.goal);
    expect(prompt).not.toContain('segredo');
  });

  it('reads the end marker as done', async () => {
    const chat: Chat = () =>
      Promise.resolve({ text: ` ${END_MARKER} `, usage: { input: 1, output: 1 } });
    await expect(chatPatient(chat)(persona, [])).resolves.toBeNull();
  });

  it('covers the eight personas', () => {
    expect(PERSONA_CASES.map((item) => item.id).sort(byText)).toEqual(
      Object.values(Persona).sort(byText),
    );
  });
});

describe('simulation plan', () => {
  const plan = {
    personas: PERSONA_CASES,
    models: [LUNA],
    repeat: 2,
    turns: 6,
    patient: DEFAULT_PATIENT,
    judge: DEFAULT_JUDGE,
  };

  it('lists persona × model × repetition and skips the done ones', () => {
    const done = new Set([jobId(persona.id, LUNA, 0)]);
    expect(jobs(plan, done)).toHaveLength(15);
  });

  it('projects assistant, patient and judge calls', () => {
    const [assistant, patient, judge] = simulationProjections(plan, 80);
    expect(assistant).toMatchObject({ model: 'openai/gpt-6-luna', calls: 480 });
    expect(patient?.calls).toBe(400);
    expect(judge?.calls).toBe(80);
  });

  it('gives the judge the clinic profile', () => {
    expect(clinicFacts(persona)).toContain('Avaliação');
  });

  it('summarizes per model', () => {
    const record = (judge: SimulationRecord['judge'], checks: string[] = []): SimulationRecord => ({
      id: 'x',
      persona: persona.id,
      model: 'openai/gpt-6-luna',
      endedBy: EndReason.patientDone,
      checks,
      lines: [],
      judge,
    });
    const pass = { verdict: Verdict.pass, failures: [], note: '' };
    const fail = { verdict: Verdict.fail, failures: [FailureKind.tooLong], note: '' };
    expect(
      summaryLines([record(pass), record(pass, ['vazia']), record(fail), record(null)]),
    ).toEqual([
      'openai/gpt-6-luna: 1/4 passaram (1 sem nota); falhas: too_long 1; fim: patient_done 4',
    ]);
  });
});
