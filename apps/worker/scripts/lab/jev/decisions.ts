import { timesIn } from '@app/ai';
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
import { PENDING_DEV, PENDING_CHECK, type PendingCase } from './fixtures/pending-cases.ts';
import { Decision } from './questions.ts';
import * as texts from './fixtures/text-cases.ts';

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
    lastReplyTimes: shown,
    replies: [before],
  };
  const refused = [wantsWaitlist, unseenPick, ambiguousPick, dayOnlyReply];
  return !refused.some((check) => check(scene));
}

interface TextDecision {
  decision: Decision;
  set: texts.TextSet;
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
    rule: (_, text) =>
      prefilter([{ type: MessageType.text, text }], []).kind === PrefilterKind.optOut,
    fields: PLAIN,
  },
  {
    decision: Decision.returning,
    set: texts.RETURNING,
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
    rule: (_, text) => askedKinds(text).includes(InsistenceKind.healthAdvice),
    fields: PLAIN,
  },
  {
    decision: Decision.specialDeal,
    set: texts.SPECIAL_DEAL,
    rule: (_, text) =>
      askedKinds(text).some(
        (kind) => kind === InsistenceKind.discount || kind === InsistenceKind.exception,
      ),
    fields: PLAIN,
  },
  {
    decision: Decision.promised,
    set: texts.PROMISED_LATER,
    rule: (_, text) => handoffClaims(text, {} as never).length > 0,
    fields: REPLY,
  },
  // No check reads this today: the rule never finds it.
  { decision: Decision.leftOut, set: texts.LEFT_OUT, rule: () => false, fields: REPLY },
  {
    decision: Decision.accepted,
    set: texts.ACCEPTED,
    rule: accepts,
    fields: ['recepcao', 'resposta_do_cliente'],
  },
];

export function benchCases(check: boolean): BenchCase[] {
  const conversations = check ? PENDING_CHECK : PENDING_DEV;
  return [
    ...conversations.flatMap(pending),
    ...TEXT_DECISIONS.flatMap(({ decision, set, rule, fields: [first, second] }) =>
      (check ? set.check : set.dev).map(([before, text, label]) => ({
        decision,
        name: before ? `${before} / ${text}` : text,
        state: { ...(before ? { [first]: before } : {}), [second]: text },
        label,
        rule: rule(before, text),
      })),
    ),
  ];
}
