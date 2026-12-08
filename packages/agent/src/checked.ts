import {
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

// Spec 04, "Validação da saída": check, retry once with the correction, then give up
// (the caller hands off). Jev complements the rules and fails safe (null = rules only).

const VIOLATION_TEXT: Readonly<Record<Violation, string>> = {
  [Violation.empty]: 'a resposta veio vazia',
  [Violation.tooLong]: 'a resposta passou de 900 caracteres; seja mais concisa',
  [Violation.systemMarkup]: 'a resposta tinha marcação de sistema',
  [Violation.forbiddenPrice]: 'a especialidade proíbe informar valores',
  [Violation.unknownPrice]: 'citou um valor que não está no perfil nem veio de ferramenta',
  [Violation.unknownTime]:
    'citou um horário que não veio de ferramenta. Se o paciente pediu um horário que não está livre, diga que esse não está livre sem repetir o número e ofereça os horários que consultar_horarios devolver (chame de novo se precisar)',
  [Violation.unknownSlot]:
    'citou um dia com horário que consultar_horarios não devolveu; cite o dia e o horário exatamente como a ferramenta devolveu (chame de novo se precisar)',
  [Violation.unconfirmedAction]:
    'afirmou uma ação (agendar, cancelar, remarcar) sem a ferramenta confirmar',
  [Violation.unconfirmedPayment]:
    'disse que o pagamento ou o sinal foi recebido sem a ferramenta mostrar o sinal pago; diga que o profissional confirma o recebimento',
  [Violation.forbiddenTerm]: 'usou um termo proibido pela especialidade',
  [Violation.clinicalConduct]: 'deu orientação clínica',
  [Violation.internalTerm]:
    'usou uma palavra interna (perfil, ferramenta, sistema, prompt, base de conhecimento); fale como a recepção ("aceitamos Pix"), sem dizer de onde vem a informação',
  [Violation.unknownLink]:
    'escreveu um link de agendamento que não veio de enviar_link_agendamento; use só o link que a ferramenta devolveu',
  [Violation.thirdPerson]:
    'falou do profissional em terceira pessoa ("com o Dr. ..."); você é o próprio profissional: fale em primeira pessoa ("tenho às 9h", "te respondo por aqui"), sem o seu nome',
  [Violation.thirdParty]:
    'deu a entender que outra pessoa tem horário ou consulta; diga só que não passa informação de outras pessoas, sem confirmar nem negar nada sobre ela',
  [Violation.unsentLink]:
    'ofereceu mandar o link de agendamento em vez de mandar; chame enviar_link_agendamento e mande o link que ela devolver nesta resposta, sem perguntar antes',
  [Violation.reservedNotConfirmed]:
    'chamou de confirmado um horário que fica só reservado até o sinal ser pago; diga que está reservado e que se confirma com o sinal',
  [Violation.unbackedClaim]:
    'disse que tem horários (ou ofereceu consultar) sem chamar consultar_horarios, ou que anotou ou registrou algo que nenhuma ferramenta registrou; consulte antes de falar em horários e não diga que anotou o que não foi registrado',
};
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

export type Checked = { ok: true; result: GenerateResult } | { ok: false; violations: Violation[] };

/**
 * H-120 (lab dados-de-outro): a privacy refusal that kept naming the other person ("o horário da
 * Carla") failed twice and was handed off; the fixed refusal says the same without naming her.
 */
export const onlyThirdParty = (violations: readonly Violation[]): boolean =>
  violations.length > 0 && violations.every((violation) => violation === Violation.thirdParty);

export async function generateChecked(call: CheckedCall): Promise<Checked> {
  const first = await attempt(call, []);
  if (first.violations.length === 0) return { ok: true, result: first.result };
  const second = await attempt(call, first.violations);
  return second.violations.length === 0
    ? { ok: true, result: second.result }
    : { ok: false, violations: second.violations };
}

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
  return { result, violations: await check(gateway, { turn, input, result }) };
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
  if (violations.length || input.profile.sensitivity !== Sensitivity.health) return violations;
  const { clinical } = await gateway.judge(turn, {
    state: { resposta_da_recepcao: result.text },
    questions: { clinical: JUDGE_QUESTIONS[JudgeQuestionId.clinicalAdvice] },
  });
  const advice =
    clinical?.kind === JudgeKind.noul &&
    clinical.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.clinicalAdvice];
  return advice ? [Violation.clinicalConduct] : [];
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
