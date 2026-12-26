import {
  AgentCopy,
  buildState,
  loadCommitted,
  loadReference,
  loadTenantContext,
  nextDayOnly,
  patientQuery,
  preferencesOf,
  updateSignals,
  type AgentInput as TenantAgentInput,
} from '@app/agent';
import { readMediaInfo, type PreregField } from '@app/core';
import { MessageAuthor, MessageType, type Tx } from '@app/db';
import type { ModelMessage } from 'ai';
import { BUSY_MESSAGE } from '../conversation/turn-types.ts';
import { handedBack } from './handed-back.ts';
import { configuredFields, fieldsToAsk, PREREG_WORD } from './preregistration.ts';

// Spec 04, "Contexto do prompt": everything the agent knows comes from here, read inside
// the tenant transaction. Recent history: the last 20 messages; older ones are summarized.
export const HISTORY_LIMIT = 20;
/**
 * H-186: the summary is extended only once this many messages have left the window (about five
 * turns), not on every turn; until then they stay in the history, after the summary's cut.
 */
export const SUMMARY_BATCH = 10;

const PLACEHOLDER: Partial<Record<MessageType, string>> = {
  [MessageType.audio]: '[áudio que não deu para ouvir]',
  [MessageType.image]: '[imagem]',
  [MessageType.document]: '[documento]',
  [MessageType.sticker]: '[figurinha]',
  [MessageType.location]: '[localização]',
  [MessageType.unsupported]: '[mensagem que não deu para abrir]',
};
// The transcript enters the turn as the patient's words, marked as audio (spec 03).
/** H-215: media that arrived while the professional had the conversation, never transcribed. */
const NOT_TRANSCRIBED = '[áudio não transcrito]';
const AUDIO_PREFIX = '[áudio transcrito] ';
const PROFESSIONAL_PREFIX = '[o profissional respondeu] ';
// H-247: reminders, waitlist offers and return messages; without them "quero!" answers nothing.
const AUTOMATIC_PREFIX = '[mensagem automática do consultório] ';
const AUTHOR_PREFIX: Partial<Record<MessageAuthor, string>> = {
  [MessageAuthor.human]: PROFESSIONAL_PREFIX,
  [MessageAuthor.system]: AUTOMATIC_PREFIX,
};
const ASSISTANT_ROLE = 'assistant';
export interface AgentInput extends TenantAgentInput {
  contactId: string;
  /** H-110: the pre-registration fields the owner allows; empty when the feature is off. */
  preregistration?: readonly PreregField[];
}

export async function loadAgentInput(
  tx: Tx,
  conversationId: string,
  now: Date,
): Promise<AgentInput> {
  const conversation = await loadConversation(tx, conversationId);
  const tenant = await loadTenantContext(tx, conversation.tenantId);
  const { history, firstMessage } = await loadHistory(tx, conversation);
  const contactName = conversation.contact.name ?? undefined;
  const configured = await configuredFields(tx, conversation.tenantId);
  const parts = { conversation, tenant, history, firstMessage, now, configured };
  // H-228: the first reply after the professional handed the conversation back.
  const back = (await handedBack(tx, conversation)) ? { handedBack: true } : {};
  const state = { ...(await stateOf(tx, parts)), ...back };
  return {
    ...tenant,
    state,
    history,
    personalNames: [contactName, ...tenant.personalNames].filter((name): name is string =>
      Boolean(name),
    ),
    contactId: conversation.contactId,
    preregistration: configured,
  };
}

interface StateParts {
  conversation: Awaited<ReturnType<typeof loadConversation>>;
  tenant: Awaited<ReturnType<typeof loadTenantContext>>;
  history: ModelMessage[];
  firstMessage: boolean;
  now: Date;
  /** H-110: the owner's pre-registration fields; empty when the feature is off. */
  configured: readonly PreregField[];
}

const loadConversation = (tx: Tx, id: string) =>
  tx.conversation.findUniqueOrThrow({
    where: { id },
    include: { contact: { include: { facts: true } } },
  });

async function stateOf(tx: Tx, parts: StateParts) {
  const { conversation, tenant, history, firstMessage, now } = parts;
  const booked = await hasAppointment(tx, conversation.contactId);
  const asked = askedBefore(history);
  // H-122: from the whole conversation, not the 20-message window.
  const signals = await updateSignals(tx, conversation.id);
  return buildState({
    now,
    timezone: tenant.timezone,
    contactName: conversation.contact.name ?? undefined,
    firstMessage,
    summary: conversation.summary,
    ...hoursOf(tenant, now),
    reference: await loadReference(tx, patientQuery(history)),
    preferences: preferencesOf(conversation.contact, now), // H-80: structured only, never the notes
    returning: firstMessage && booked,
    emailAsked: asked.emailAsked,
    nameAsked: asked.nameAsked,
    ...signals,
    // H-110: newcomers only (no appointment on file yet), once per conversation.
    preregistration: fieldsToAsk(
      {
        configured: parts.configured,
        returning: booked,
        asked: asked.preregAsked,
        nameAsked: asked.nameAsked,
      },
      conversation.contact,
    ),
    committed: await loadCommitted(tx, {
      conversationId: conversation.id,
      contactId: conversation.contactId,
      since: conversation.summaryUntil,
      now,
      timezone: tenant.timezone,
    }),
  });
}

/** H-95: lab batch 6 asked for the e-mail again at a second booking; the rule says once. */
const EMAIL_WORD = /e-?mail/i;
/** H-99: lab batch 8 asked for the full name four times after "João é só". */
const FULL_NAME = /nome completo/i;
const asked = (history: readonly ModelMessage[], word: RegExp): boolean =>
  history.some(
    (message) => message.role === ASSISTANT_ROLE && word.test(JSON.stringify(message.content)),
  );
/** H-70 and H-99: closed-now promise and today's opening hours, from the weekly rules. */
const hoursOf = (tenant: Parameters<typeof nextDayOnly>[0], now: Date) => ({
  nextDayOnly: nextDayOnly(tenant, now),
  hours: tenant.availability,
});
const askedBefore = (history: readonly ModelMessage[]) => ({
  emailAsked: asked(history, EMAIL_WORD),
  nameAsked: asked(history, FULL_NAME),
  preregAsked: asked(history, PREREG_WORD),
});

/**
 * H-95: with autonomy off every message got the away notice again (lab caos-autonomy_off, five in
 * a row). Once until someone answers: the professional's reply resets it. null: send nothing.
 */
export function awayReply<T>(
  input: { profile: Parameters<typeof AgentCopy.away>[0]; history: AgentInput['history'] },
  reply: (away: string) => T,
): T | null {
  const away = AgentCopy.away(input.profile);
  const last = input.history.filter((message) => message.role === ASSISTANT_ROLE).at(-1);
  // JSON.stringify, as in checked.ts: the content type narrows differently under tsc and eslint.
  const sent = JSON.stringify(last?.content ?? '').startsWith(JSON.stringify(away).slice(0, -1));
  return sent ? null : reply(away);
}

/** H-94: any appointment on file, past or cancelled too: the welcome is for newcomers only. */
async function hasAppointment(tx: Tx, contactId: string): Promise<boolean> {
  const found = await tx.appointment.findFirst({ where: { contactId }, select: { id: true } });
  return found !== null;
}

async function loadHistory(
  tx: Tx,
  { id: conversationId, summaryUntil }: { id: string; summaryUntil: Date | null },
): Promise<{ history: ModelMessage[]; firstMessage: boolean }> {
  const latest = await tx.message.findMany({
    where: { conversationId, imported: false }, // E-24b: imported history is never model context
    orderBy: { createdAt: 'desc' },
    take: HISTORY_LIMIT + SUMMARY_BATCH,
  });
  // H-186: the last 20, plus any older message the summary has not taken in yet.
  const unsummarized = (message: { createdAt: Date }) =>
    !summaryUntil || message.createdAt > summaryUntil;
  const recent = latest.filter((message, index) => index < HISTORY_LIMIT || unsummarized(message));
  const answered = await tx.message.count({
    where: {
      conversationId,
      imported: false,
      author: { in: [MessageAuthor.ai, MessageAuthor.human] },
    },
  });
  const history = recent
    .toReversed()
    .map(toModelMessage)
    .filter((message) => message !== null);
  return { history, firstMessage: answered === 0 };
}

function placeholder(message: { type: MessageType; media: unknown }): string {
  if (message.type === MessageType.audio && readMediaInfo(message.media)?.skipped)
    return NOT_TRANSCRIBED;
  return PLACEHOLDER[message.type] ?? '';
}

function toModelMessage(message: {
  author: MessageAuthor;
  type: MessageType;
  text: string | null;
  media: unknown;
}): ModelMessage | null {
  const spoken = message.type === MessageType.audio && message.text ? AUDIO_PREFIX : '';
  const text = spoken + (message.text ?? placeholder(message));
  // H-245: "já te respondo" is not an answer; the retry must see the question as the last line.
  if (!text || text === BUSY_MESSAGE) return null;
  if (message.author === MessageAuthor.patient) return { role: 'user', content: text };
  return { role: 'assistant', content: (AUTHOR_PREFIX[message.author] ?? '') + text };
}
