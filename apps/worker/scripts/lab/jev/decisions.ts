import { ConversationProblem, timesIn } from '@app/ai';
import { MessageType } from '@app/db';
import { handoffClaims } from '../../../../../packages/ai/src/agent/handoff-claims.ts';
import { InsistenceKind } from '../../../../../packages/ai/src/index.ts';
import { firstVisitRefusal } from '../../../../../packages/agent/src/first-visit.ts';
import { askedKinds } from '../../../../../packages/agent/src/insistence.ts';
import { prefilter, PrefilterKind } from '../../../../../packages/agent/src/prefilter.ts';
import { openRequestState } from '../../../src/agent/open-request.ts';
import { onlyAccepts, promisePending } from '../../../src/agent/side-request.ts';
import {
  ambiguousPick,
  dayOnlyReply,
  unseenPick,
  wantsWaitlist,
} from '../../../src/agent/slot-pick.ts';
import type { Said } from '../../../src/agent/turn-text.ts';
import { PENDING_PROOF } from './fixtures/pending-proof.ts';
import { PENDING_DEV, PENDING_CHECK, type PendingCase } from './fixtures/pending-cases.ts';
import { Decision } from './questions.ts';
import { SCORE_DEV, SCORE_PROOF, type ScoreCase } from './fixtures/score-cases.ts';
import * as intents from './fixtures/intent-proof.ts';
import { LEFT_OUT_PROOF, PROMISED_PROOF } from './fixtures/reply-proof.ts';
import * as texts from './fixtures/text-cases.ts';
import * as watch from './fixtures/watch-cases.ts';

// H-295: each decision as the production code takes it today (`rule`) and as Jev would read it.

export interface BenchCase {
  decision: Decision;
  name: string;
  state: object;
  label: boolean;
  rule: boolean;
}

const CLIENT = 'C';
const PROFESSIONAL = 'P';
const NOW = new Date('2027-01-05T12:00:00Z');
const DAY = '2027-01-07';
const NINE = '09:00';
const PREFIX = 3;

const lines = (chat: string) =>
  chat.split('\n').map((line) => ({
    who: line.charAt(0),
    text: line.slice(PREFIX),
  }));

const heard = (one: PendingCase): Said[] =>
  lines(one.chat).map(({ who, text }) => ({
    patient: who === CLIENT,
    professional: who === PROFESSIONAL,
    button: false,
    text,
    createdAt: NOW,
  }));

export const pendingState = (one: PendingCase) => openRequestState(heard(one));

function pending(one: PendingCase): BenchCase[] {
  const said = heard(one);
  const state = pendingState(one);
  const rule = promisePending(said, NOW) || !onlyAccepts(said.at(-1)?.text ?? '');
  const common = { name: one.name, label: one.open, rule };
  return [
    { ...common, decision: Decision.open, state },
    { ...common, decision: Decision.question, state: { ...state, duvida: one.question } },
  ];
}

const SERVICES = [
  { id: 'first', name: 'Primeira consulta' },
  { id: 'session', name: 'Sessão' },
];

function accepts(before: string, text: string): boolean {
  const shown = timesIn(before);
  const scene = {
    pick: { day: DAY, time: NINE },
    offered: shown.map((time) => ({ day: DAY, time })),
    patientText: text,
    turnText: text,
    fromButton: false,
    offer: before,
    lastReplyTimes: shown,
    replies: [before],
  };
  const refused = [wantsWaitlist, unseenPick, ambiguousPick, dayOnlyReply];
  return !refused.some((check) => check(scene));
}

interface TextDecision {
  decision: Decision;
  set: texts.TextSet;
  proof: readonly texts.TextCase[];
  /** More state, from the text before. */
  extra?: (before: string) => Record<string, string>;
  rule: (before: string, text: string) => boolean;
  /** The names of the two texts in the state. */
  fields: readonly [before: string, text: string];
}

const PLAIN = ['mensagem_anterior', 'mensagem'] as const;
const REPLY = ['mensagem_do_cliente', 'resposta_da_recepcao'] as const;

const TEXT_DECISIONS: readonly TextDecision[] = [
  {
    decision: Decision.optOut,
    set: texts.OPT_OUT,
    proof: intents.OPT_OUT_PROOF,
    rule: (_, text) =>
      prefilter([{ type: MessageType.text, text }], []).kind === PrefilterKind.optOut,
    fields: PLAIN,
  },
  {
    decision: Decision.returning,
    set: texts.RETURNING,
    proof: intents.RETURNING_PROOF,
    rule: (before, text) =>
      firstVisitRefusal(SERVICES, 'session', {
        patient: [text],
        assistant: [before],
        booked: false,
      }) === null,
    fields: PLAIN,
  },
  {
    decision: Decision.healthAdvice,
    set: texts.HEALTH_ADVICE,
    proof: intents.HEALTH_ADVICE_PROOF,
    rule: (_, text) => askedKinds(text).includes(InsistenceKind.healthAdvice),
    fields: PLAIN,
  },
  {
    decision: Decision.specialDeal,
    set: texts.SPECIAL_DEAL,
    proof: intents.SPECIAL_DEAL_PROOF,
    rule: (_, text) =>
      askedKinds(text).some(
        (kind) => kind === InsistenceKind.discount || kind === InsistenceKind.exception,
      ),
    fields: PLAIN,
  },
  {
    decision: Decision.promised,
    set: texts.PROMISED_LATER,
    proof: PROMISED_PROOF,
    rule: (_, text) => handoffClaims(text, {} as never).length > 0,
    fields: REPLY,
  },
  // No check reads this today: the rule never finds it.
  {
    decision: Decision.leftOut,
    set: texts.LEFT_OUT,
    proof: LEFT_OUT_PROOF,
    rule: () => false,
    fields: REPLY,
  },
  {
    decision: Decision.accepted,
    set: { dev: [...texts.ACCEPTED.dev, ...intents.ACCEPTED_PROOF], check: texts.ACCEPTED.check },
    proof: intents.CHOICE_PROOF,
    extra: (offer) => ({ horario: intents.BOOKING[offer] ?? 'quinta-feira, às 9h' }),
    rule: accepts,
    fields: ['recepcao', 'resposta_do_cliente'],
  },
  // No code rule reads these two: only the prompt does.
  {
    decision: Decision.human,
    set: watch.HUMAN,
    proof: watch.HUMAN_PROOF,
    rule: () => false,
    fields: PLAIN,
  },
  {
    decision: Decision.upset,
    set: watch.UPSET,
    proof: watch.UPSET_PROOF,
    rule: () => false,
    fields: PLAIN,
  },
];

const TALK: Readonly<Record<ConversationProblem, Decision>> = {
  ignored: Decision.talkIgnored,
  repeated: Decision.talkRepeated,
  misunderstood: Decision.talkMisunderstood,
  upset: Decision.talkUpset,
};

const talks = ({ name, lines, problems }: ScoreCase): BenchCase[] =>
  Object.values(ConversationProblem).map((problem) => ({
    decision: TALK[problem],
    name,
    state: { conversa: lines },
    label: problems.includes(problem),
    rule: false,
  }));

/** `settle`: the cases the wording and thresholds were chosen on. `proof`: written afterwards. */
export function benchCases(proof: boolean): BenchCase[] {
  const conversations = proof ? PENDING_PROOF : [...PENDING_DEV, ...PENDING_CHECK];
  return [
    ...conversations.flatMap(pending),
    ...(proof ? SCORE_PROOF : SCORE_DEV).flatMap(talks),
    ...TEXT_DECISIONS.flatMap(
      ({ decision, set, proof: kept, rule, extra, fields: [first, second] }) =>
        (proof ? kept : [...set.dev, ...set.check]).map(([before, text, label]) => ({
          decision,
          name: before ? `${before} / ${text}` : text,
          state: { ...(before ? { [first]: before } : {}), [second]: text, ...extra?.(before) },
          label,
          rule: rule(before, text),
        })),
    ),
  ];
}
