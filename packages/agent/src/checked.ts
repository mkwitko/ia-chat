import {
  ADVISORY,
  centsIn,
  conversationBlocks,
  datedSlotsIn,
  factsFromToolOutputs,
  Identity,
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  Task,
  patientCentsIn,
  patientTimesIn,
  timesIn,
  validateReply,
  Violation,
  type AgentProfile,
  type AiGateway,
  type GenerateResult,
  type ToolOutput,
} from '@app/ai';
import { Sensitivity } from '@app/core';
import type { ModelMessage, ToolSet } from 'ai';
import type { AgentInput } from './input.ts';
import { VIOLATION_TEXT } from './violation-text.ts';

// Spec 04, "Validação da saída": check, retry once with the correction, then give up
// (the caller hands off). Jev complements the rules and fails safe (null = rules only).

const RETRY_INTRO = 'Sua resposta anterior foi recusada pela verificação porque';
const RETRY_OUTRO = 'Reescreva a resposta ao paciente sem isso.';
const TOOL_ROLE = 'tool';
const ASSISTANT_ROLE = 'assistant';
const USER_ROLE = 'user';
const TOOL_RESULT = 'tool-result';

export interface CheckedCall {
  gateway: AiGateway;
  turn: { tenantId: string; conversationId?: string; turnId?: string };
  input: AgentInput;
  tools: ToolSet;
  /** Runs before each attempt, so state the tools kept from a failed one can be cleared. */
  onAttempt?: () => void;
}

type CatalogProfile = Pick<AgentProfile, 'services' | 'business' | 'knowledge'>;

/** H-123: `advisory`, low-precision violations of the sent reply: logged by name, never blocking. */
export type Checked =
  | { ok: true; result: GenerateResult; advisory: Violation[] }
  | { ok: false; violations: Violation[] };

export async function generateChecked(call: CheckedCall): Promise<Checked> {
  const first = await attempt(call, []);
  if (first.violations.length === 0) return passed(first);
  const second = await attempt(call, first.violations);
  return second.violations.length === 0
    ? passed(second)
    : { ok: false, violations: second.violations };
}

const passed = ({
  result,
  advisory,
}: {
  result: GenerateResult;
  advisory: Violation[];
}): Checked => ({
  ok: true,
  result,
  advisory,
});

async function attempt(call: CheckedCall, previous: readonly Violation[]) {
  const { gateway, turn, input, tools } = call;
  call.onAttempt?.();
  const feedback = previous.length
    ? [
        {
          text: `${RETRY_INTRO} ${previous.map((v) => VIOLATION_TEXT[v]).join('; ')}. ${RETRY_OUTRO}`,
          cache: false,
        },
      ]
    : [];
  const result = await gateway.generate({
    task: Task.conversation,
    ...turn,
    system: [...conversationBlocks(input.profile, input.state), ...feedback],
    messages: input.history,
    tools,
  });
  const found = await check(gateway, { turn, input, result });
  return {
    result,
    violations: found.filter((violation) => !ADVISORY.has(violation)),
    advisory: found.filter((violation) => ADVISORY.has(violation)),
  };
}

async function check(
  gateway: AiGateway,
  { turn, input, result }: { turn: CheckedCall['turn']; input: AgentInput; result: GenerateResult },
): Promise<Violation[]> {
  const violations = validateReply(result.text, {
    catalogCents: catalogCents(input.profile),
    pricesForbidden: input.profile.pricesForbidden,
    sensitivity: input.profile.sensitivity,
    forbiddenTerms: input.forbiddenTerms,
    // Times the tenant wrote anywhere in its profile are facts too (hours, knowledge, arrival).
    allowedTimes: [...profileTimes(input), ...offeredTimes(input), ...committedTimes(input)],
    // H-123: only earlier offers and the agenda back "tenho às 9h"; the opening hours do not.
    offeredTimes: [...offeredTimes(input), ...committedTimes(input)],
    patientTimes: textTimes(input, USER_ROLE, patientTimesIn),
    patientCents: textOf(input, USER_ROLE).flatMap(patientCentsIn),
    patientText: textOf(input, USER_ROLE).join('\n'),
    // H-95: a day with a time must be one the state or an earlier (checked) reply already holds.
    knownSlots: [...committedLines(input), ...textOf(input, ASSISTANT_ROLE)].flatMap(datedSlotsIn),
    // Live appointments: a reply may restate them ("está marcada para quarta às 11h").
    bookedTimes: input.state.appointments.flatMap(timesIn),
    // H-99: "que horas são?" answered with the state's clock is no invented time.
    now: input.state.now,
    // H-118: the professional's own voice never names him in the third person.
    ...(input.profile.identity === Identity.professional
      ? { ownName: input.profile.professionalName }
      : {}),
    knownNames: knownNames(input),
    facts: factsFromToolOutputs(toolOutputsOf(result.messages)),
  });
  const blocking = violations.some((violation) => !ADVISORY.has(violation));
  if (blocking || input.profile.sensitivity !== Sensitivity.health) return violations;
  const { clinical } = await gateway.judge(turn, {
    state: { resposta_da_recepcao: result.text },
    questions: { clinical: JUDGE_QUESTIONS[JudgeQuestionId.clinicalAdvice] },
  });
  const advice =
    clinical?.kind === JudgeKind.noul &&
    clinical.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.clinicalAdvice];
  return advice ? [...violations, Violation.clinicalConduct] : violations;
}

interface NameSources {
  profile: Pick<AgentProfile, 'professionalName' | 'services' | 'business'>;
  state: Pick<AgentInput['state'], 'contactName' | 'appointments' | 'done' | 'offers'>;
}

/** H-121: the person, the team, the services and the agenda lines are no third party. */
export function knownNames({ profile, state }: NameSources): string[] {
  return [
    state.contactName ?? '',
    profile.professionalName,
    ...(profile.business?.team ?? []),
    ...profile.services.map((service) => service.name),
    ...committedLines({ state }),
  ];
}

/** Tool results of this call, as plain outputs for the facts. */
function toolOutputsOf(messages: readonly ModelMessage[]): ToolOutput[] {
  return messages.flatMap((message) => {
    if (message.role !== TOOL_ROLE) return [];
    return message.content.flatMap((part) =>
      part.type === TOOL_RESULT
        ? [{ tool: part.toolName, output: 'value' in part.output ? part.output.value : null }]
        : [],
    );
  });
}

/** Times the state shows: appointments and the latest offer, read from the tables (committed.ts). */
function committedTimes(input: AgentInput): string[] {
  return committedLines(input).flatMap(timesIn);
}

const committedLines = ({ state }: Pick<NameSources, 'state'>): string[] => [
  ...state.appointments,
  ...state.done,
  ...(state.offers ?? []),
];

/** Times the assistant already offered in earlier replies: those replies passed this same check. */
export function offeredTimes(input: Pick<AgentInput, 'history'>): string[] {
  return textTimes(input, ASSISTANT_ROLE);
}

/** Times written in the plain-text messages of one role. */
function textTimes(
  input: Pick<AgentInput, 'history'>,
  role: string,
  read: (text: string) => string[] = timesIn,
): string[] {
  return textOf(input, role).flatMap(read);
}

/** The plain-text messages of one role. */
function textOf({ history }: Pick<AgentInput, 'history'>, role: string): string[] {
  return history.flatMap((message) =>
    // JSON.stringify: the content type narrows differently under tsc and eslint; text is all we need.
    message.role === role && !Array.isArray(message.content)
      ? [JSON.stringify(message.content)]
      : [],
  );
}

function profileTimes(input: AgentInput): string[] {
  const { profile } = input;
  const texts = [
    ...profile.hours,
    ...knowledgeTexts(profile),
    profile.arrival ?? '',
    profile.cancellationRule ?? '',
  ];
  return texts.flatMap(timesIn);
}

/** Services, packages and the amounts the owner wrote in the knowledge base ("pelo site: R$ 790"). */
export function catalogCents(profile: CatalogProfile): number[] {
  return [
    ...profile.services.map((service) => service.priceCents),
    ...(profile.business?.packages ?? []).map((item) => item.priceCents),
    ...knowledgeTexts(profile).flatMap(centsIn),
  ];
}

const knowledgeTexts = (profile: Pick<AgentProfile, 'knowledge'>): string[] =>
  profile.knowledge.map((item) => `${item.question} ${item.answer}`);
