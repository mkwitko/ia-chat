import { BudgetExceededError, type AgentProfile, type AiGateway } from '@app/ai';
import { toneText, type Formality } from '@app/core';
import { Autonomy, MessageType, type Db } from '@app/db';
import type { ModelMessage } from 'ai';
import { blockedText } from '../blocked.ts';
import { generateChecked } from '../checked.ts';
import { AgentCopy } from '../copy.ts';
import { hoursNow } from '../hours-now.ts';
import { identified, introducedAfter } from '../identity.ts';
import type { AgentInput } from '../input.ts';
import { prefilter, PrefilterKind, urgencyClass } from '../prefilter.ts';
import { loadTenantContext, type TenantContext } from '../profile.ts';
import { loadReference, patientQuery } from '../reference.ts';
import { proposalLabel } from '../proposal.ts';
import type { ToolEffects } from '../shared-tools.ts';
import { buildState } from '../state.ts';
import { triageDone } from '../triage.ts';
import { simulatorTools } from './dry-tools.ts';
import { sourcesOf, type Source } from './sources.ts';

// Spec 10, "Simulador": the configured assistant on a throwaway chat. Same pre-filters, same
// prompt, same output checks as a real turn, but nothing is read from or written to a
// conversation, no patient exists, and the effect tools run as a rehearsal (H-129, dry-tools.ts).

export const SimRole = { patient: 'patient', assistant: 'assistant' } as const;
export type SimRole = (typeof SimRole)[keyof typeof SimRole];

export interface SimulatedMessage {
  role: SimRole;
  text: string;
}

export interface SimulationReply {
  text: string;
  /** Fixed answers (emergency, opt-out, away) come from code, with no model call. */
  fixed: boolean;
  handoff: boolean;
  sources: Source[];
  /** H-129: what the turn would do ("agendar …"); nothing was written. Null when nothing. */
  action: string | null;
}

/** Spec 10: one simulation can try the other formality; nothing is saved. */
export interface SimulationRequest {
  tenantId: string;
  messages: readonly SimulatedMessage[];
  formality?: Formality;
}

export interface SimulatorDeps {
  db: Db;
  gateway: AiGateway;
  now?: () => Date;
}

/** Same window as a real conversation (spec 04): the last 20 messages. */
const HISTORY_LIMIT = 20;
const NO_SOURCES: Source[] = [];

const loadPractice = (
  { db }: SimulatorDeps,
  { request, history, now }: { request: SimulationRequest; history: ModelMessage[]; now: Date },
) =>
  db.withTenant(request.tenantId, async (tx) => {
    const tenant = await loadTenantContext(tx, request.tenantId);
    return {
      tenant,
      reference: await loadReference(tx, patientQuery(history)),
      open: await hoursNow(tx, tenant, now),
    };
  });

/** The last message is the patient's; the ones before it are the chat so far. */
export async function simulateTurn(
  deps: SimulatorDeps,
  request: SimulationRequest,
): Promise<SimulationReply> {
  const now = deps.now?.() ?? new Date();
  const chat = request.messages.slice(-HISTORY_LIMIT);
  const history = chat.map(toModelMessage);
  const { tenant, reference, open } = await loadPractice(deps, { request, history, now });
  const input: AgentInput = {
    ...tenant,
    profile: withFormality(tenant, request.formality),
    state: buildState({
      now,
      timezone: tenant.timezone,
      contactName: undefined,
      firstMessage: !chat.some((message) => message.role === SimRole.assistant),
      summary: null,
      ...open,
      reference,
      triageDone: triageDone(history),
    }),
    history,
  };
  const fixed = fixedReply(input, chat.at(-1)?.text ?? '');
  if (fixed)
    return {
      text: introducedAfter(fixed, input),
      fixed: true,
      handoff: false,
      sources: NO_SOURCES,
      action: null,
    };
  return generate(deps, { input, now });
}

/** The tone text rebuilt with another formality, only for this simulation. */
function withFormality(tenant: TenantContext, formality: Formality | undefined): AgentProfile {
  if (!formality) return tenant.profile;
  return { ...tenant.profile, tone: toneText({ ...tenant.toneAnswers, formality }) };
}

function toModelMessage({ role, text }: SimulatedMessage): ModelMessage {
  return { role: role === SimRole.patient ? 'user' : 'assistant', content: text };
}

/** Pre-filter answers and the autonomy "off" notice: no model involved. */
function fixedReply(input: AgentInput, last: string): string | undefined {
  const said = [{ type: MessageType.text, text: last }];
  const { kind } = prefilter(said, input.urgencyTerms);
  // The simulator warns nobody, so it shows the answer that promises no warning.
  if (kind === PrefilterKind.urgency)
    return AgentCopy.emergency(false, urgencyClass(said), input.profile.identity);
  if (kind === PrefilterKind.optOut) return AgentCopy.optOutConfirmation;
  if (input.autonomy === Autonomy.off) return AgentCopy.away(input.profile);
  return undefined;
}

async function generate(
  deps: SimulatorDeps,
  { input, now }: { input: AgentInput; now: Date },
): Promise<SimulationReply> {
  const effects: ToolEffects = { handoff: false };
  const tools = simulatorTools(deps.db, { input, now, effects });
  try {
    const checked = await generateChecked({
      gateway: deps.gateway,
      turn: { tenantId: input.tenantId },
      input,
      tools,
      // A refused attempt's action is not the turn's: the retry starts clean.
      onAttempt: () => {
        delete effects.proposal;
      },
    });
    if (!checked.ok) {
      // The last history message is the patient's; JSON.stringify, as in checked.ts.
      const said = JSON.stringify(input.history.at(-1)?.content ?? '');
      const text = blockedText(checked.violations, said);
      return text ? fixedText(text) : handoffNotice(input);
    }
    const { text, messages } = checked.result;
    return {
      text: identified(text, input),
      fixed: false,
      handoff: effects.handoff,
      sources: sourcesOf({ text, messages }, input.profile),
      action: effects.proposal ? proposalLabel(effects.proposal) : null,
    };
  } catch (error) {
    if (error instanceof BudgetExceededError) return handoffNotice(input);
    throw error;
  }
}

function fixedText(text: string): SimulationReply {
  return { text, fixed: true, handoff: false, sources: NO_SOURCES, action: null };
}

function handoffNotice(input: AgentInput): SimulationReply {
  return {
    text: AgentCopy.handoffNotice(input.profile),
    fixed: true,
    handoff: true,
    sources: NO_SOURCES,
    action: null,
  };
}
