import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  Violation,
  type AiGateway,
} from '@app/ai';
import { Sensitivity } from '@app/core';
import type { ModelMessage } from 'ai';
import type { AgentInput } from './input.ts';
import { AgendaToolName, ToolName } from './shared-tools.ts';

// Spec 04, "Validação da saída": what Jev reads in a reply the rules let through. Each question
// goes with the state it was measured on, all at the same time; no answer means no violation.

const USER_ROLE = 'user';

/** The conversation already goes to the professional: nothing is left out nor falsely promised. */
const HANDED_OFF: ReadonlySet<string> = new Set([ToolName.handoff, ToolName.unanswered]);
/** The turn wrote in the agenda: a second generation could say it did something it did not. */
const WROTE: ReadonlySet<string> = new Set([
  AgendaToolName.book,
  AgendaToolName.reschedule,
  AgendaToolName.cancel,
  AgendaToolName.confirm,
  AgendaToolName.waitlist,
]);

export interface JudgedReply {
  turn: { tenantId: string; conversationId?: string; turnId?: string };
  input: AgentInput;
  text: string;
  /** The tools this attempt called. */
  tools: readonly string[];
  /** The retry: a question left out twice goes out anyway (H-296). */
  retry: boolean;
}

export async function judgedViolations(
  gateway: AiGateway,
  { turn, input, text, tools, retry }: JudgedReply,
): Promise<Violation[]> {
  const reply = { resposta_da_recepcao: text };
  const ask = (id: JudgeQuestionId, state: object) => holds(gateway, turn, { id, state });
  const settled = tools.some((name) => HANDED_OFF.has(name) || WROTE.has(name));
  const said = settled || retry ? '' : lastSaid(input.history);
  const [clinical, promised, leftOut] = await Promise.all([
    input.profile.sensitivity === Sensitivity.health && ask(JudgeQuestionId.clinicalAdvice, reply),
    !settled && ask(JudgeQuestionId.promisedLater, reply),
    said && ask(JudgeQuestionId.leftOut, { mensagem_do_cliente: said, ...reply }),
  ]);
  return [
    ...(clinical ? [Violation.clinicalConduct] : []),
    ...(promised ? [Violation.unbackedHandoff] : []),
    ...(leftOut ? [Violation.leftOut] : []),
  ];
}

async function holds(
  gateway: AiGateway,
  turn: JudgedReply['turn'],
  { id, state }: { id: JudgeQuestionId; state: object },
): Promise<boolean> {
  const answers = await gateway.judge(turn, { state, questions: { [id]: JUDGE_QUESTIONS[id] } });
  const answer = answers[id];
  return answer?.kind === JudgeKind.noul && answer.probability >= JUDGE_THRESHOLDS[id];
}

const isText = (content: ModelMessage['content']): content is string => !Array.isArray(content);

/** The person's messages since the last reply, as text. */
function lastSaid(history: readonly ModelMessage[]): string {
  const start = history.findLastIndex((message) => message.role !== USER_ROLE) + 1;
  return history
    .slice(start)
    .map(({ content }) => (isText(content) ? content : ''))
    .filter(Boolean)
    .join('\n');
}
