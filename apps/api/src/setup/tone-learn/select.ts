import { anonymize } from '@app/core';
import { MessageAuthor, MessageType, type Tx } from '@app/db';

// H-70, "Aprender com as minhas conversas": which messages may be read. Only what the
// professional wrote (never the patient), shortened to a sample, stripped of personal data in
// code, and without anything that talks about health. The model sees nothing else.

const MIN_LENGTH = 10;
const MAX_LENGTH = 300;
const MAX_ROWS = 400;
const MAX_MESSAGES = 60;
const MAX_CONTACT_NAMES = 2_000;
const DIACRITICS = /\p{Diacritic}/gu;

/** Words that mark a message as health content; with the urgency floor of the pre-filter. */
const HEALTH_WORDS = [
  'dor',
  'dores',
  'sintoma',
  'doenca',
  'exame',
  'laudo',
  'remedio',
  'medicamento',
  'diagnostico',
  'receita',
  'lesao',
  'tratamento',
  'cirurgia',
  'febre',
  'inflamacao',
  'fratura',
  'hernia',
  'gravidez',
  'gestante',
  'pressao',
  'diabetes',
  'cancer',
];

const plain = (text: string) => text.normalize('NFD').replaceAll(DIACRITICS, '').toLowerCase();
const WORD = /[a-z0-9]+/g;
const HEALTH_SET = new Set(HEALTH_WORDS);

/** True when a message mentions a health word (accents and case ignored, whole words). */
export function looksLikeHealth(text: string, urgencyTerms: readonly string[]): boolean {
  const folded = plain(text);
  if (urgencyTerms.some((term) => folded.includes(plain(term)))) return true;
  return (folded.match(WORD) ?? []).some((word) => HEALTH_SET.has(word));
}

export interface SelectionInput {
  /** Messages the professional wrote, from conversations or pasted. */
  messages: readonly string[];
  /** Names known in the tenant, to be replaced in code. */
  contactNames: readonly string[];
  urgencyTerms: readonly string[];
}

/** The sample sent on: right size, anonymized, no health words, no repeats. */
export function selectMessages({ messages, contactNames, urgencyTerms }: SelectionInput): string[] {
  const kept = messages
    .map((message) => message.trim())
    .filter((text) => text.length >= MIN_LENGTH && text.length <= MAX_LENGTH)
    .filter((text) => !looksLikeHealth(text, urgencyTerms))
    .map((text) => anonymize(text, contactNames));
  return [...new Set(kept)].slice(0, MAX_MESSAGES);
}

/** The professional's own messages of the chosen conversations. Never the patient's. */
export async function ownerMessagesOf(tx: Tx, conversationIds: readonly string[]) {
  if (conversationIds.length === 0) return [];
  const rows = await tx.message.findMany({
    where: {
      conversationId: { in: [...conversationIds] },
      author: MessageAuthor.human,
      type: MessageType.text,
      redactedAt: null,
      deletedAt: null,
      text: { not: null },
    },
    orderBy: { createdAt: 'desc' },
    take: MAX_ROWS,
    select: { text: true },
  });
  return rows.map((row) => row.text ?? '');
}

export async function contactNamesOf(tx: Tx): Promise<string[]> {
  const rows = await tx.contact.findMany({
    where: { name: { not: null } },
    take: MAX_CONTACT_NAMES,
    select: { name: true },
  });
  return rows.flatMap((row) => (row.name ? [row.name] : []));
}
