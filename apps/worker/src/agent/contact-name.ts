import { MessageAuthor } from '@app/db';
import { RELATION, relationOnly } from './relation-name.ts';
import type { ToolContext } from './tools.ts';

// What may be saved as a contact's name: a few words of letters. The judge catches the rest.

export const MAX_NAME_LENGTH = 80;
// ponytail: up to 5 words of letters; longer real names are cut off, the judge catches the rest.
const MAX_NAME_WORDS = 5;
const NAME_PATTERN = /^\p{L}[\p{L}'’.-]*$/u;
export const NAME_TARGET = 'contacts.name';

export function looksLikeName(text: string): boolean {
  const words = text.trim().split(/\s+/);
  return words.length <= MAX_NAME_WORDS && words.every((word) => NAME_PATTERN.test(word));
}

const DIACRITICS = /\p{M}/gu;
const NON_LETTERS = /[^\p{L}]+/u;
const plainWords = (text: string): string[] =>
  text.normalize('NFD').replace(DIACRITICS, '').toLowerCase().split(NON_LETTERS).filter(Boolean);

/** One message of the conversation, in order: the person's or a reply. */
export interface Spoken {
  patient: boolean;
  text: string;
}

const NAME_QUESTION = /(?<!\p{L})nome(?!\p{L})/iu;
/** "meu nome é", "me chamo", "pode me chamar de", "sou o/a", "aqui é (o/a)": the person names themself. */
const SELF_MARKER =
  /(?<!\p{L})(?:meu nome [ée]|me chamo|pode me chamar de|sou(?: o| a)?|aqui [ée](?: o| a)?)\s+([^,.;!?\n]+)/giu;
const PUNCTUATION = /[!?.,;]/gu;

/** The words the person used for their own name in one message. */
function ownNameWords(text: string, nameAsked: boolean): string[] {
  const marked = [...text.matchAll(SELF_MARKER)]
    .map((match) => plainWords(match[1] ?? '').slice(0, MAX_NAME_WORDS))
    .filter((words) => !RELATION.has(words[0] ?? ''));
  const answer = text.replace(PUNCTUATION, ' ').trim();
  const replied = nameAsked && looksLikeName(answer) ? [plainWords(answer)] : [];
  return [...marked, ...replied].flat();
}

/**
 * H-118, H-122 (review item 8): the name is the person's own only when they named themself
 * ("meu nome é", "sou a", "pode me chamar de") or answered the name question with a name. A name
 * mentioned for someone else ("minha mãe Ana") or no conversation text at all is no proof.
 */
export function selfIdentified(name: string, messages: readonly Spoken[]): boolean {
  const said = new Set<string>();
  let nameAsked = false;
  for (const { patient, text } of messages) {
    if (!patient) nameAsked = NAME_QUESTION.test(text);
    else for (const word of ownNameWords(text, nameAsked)) said.add(word);
  }
  const words = plainWords(name);
  if (words.length === 0 || mentionedForOther(words, messages)) return false;
  return words.every((word) => said.has(word)) || fullNameAlone(words, messages);
}

/** H-155: written after a relation word and never after "sou", "me chamo", "meu nome é". */
function mentionedForOther(words: readonly string[], messages: readonly Spoken[]): boolean {
  const said = messages.filter((one) => one.patient).map((one) => one.text);
  const marked = new Set(said.flatMap((text) => ownNameWords(text, false)));
  if (words.every((word) => marked.has(word))) return false;
  return relationOnly(words, said.map(plainWords));
}

const SENTENCE_BREAK = /[,.;!?\n]/u;
const FULL_NAME_WORDS = 2;

/** "pode ser. Carlos Teste": a sentence that is exactly the full name, nothing else. */
function fullNameAlone(words: readonly string[], messages: readonly Spoken[]): boolean {
  if (words.length < FULL_NAME_WORDS) return false;
  const wanted = words.join(' ');
  return messages.some(
    ({ patient, text }) =>
      patient && text.split(SENTENCE_BREAK).some((part) => plainWords(part).join(' ') === wanted),
  );
}

interface NameScene {
  /** The contact already has a name on file. */
  known: boolean;
  messages: readonly Spoken[];
}

/** Booking with a name the person did not give as their own: ask it first, save nothing. */
export function shouldAskName(name: string, scene: NameScene): boolean {
  return !scene.known && !selfIdentified(name, scene.messages);
}

const CAPITALISED = /^\p{Lu}/u;

/**
 * FID-03 live run: "marcar para minha mãe Ana. Eu sou Carlos." The model passed the mother's name
 * to `agendar`, which asked a name the person had already given. The name written after "sou",
 * "me chamo" (first word capitalised, then the capitalised ones after it) is the writer's.
 */
export function selfStatedName(messages: readonly Spoken[]): string | undefined {
  const names = messages
    .filter((one) => one.patient)
    .flatMap(({ text }) => [...text.matchAll(SELF_MARKER)].map((match) => markedName(match[1])));
  return names.findLast((name) => name !== undefined);
}

/** "Carlos Silva filho dela" -> "Carlos Silva": the capitalised words from the first. */
function markedName(raw = ''): string | undefined {
  const words = raw.trim().split(/\s+/);
  const end = words.findIndex((word) => !CAPITALISED.test(word));
  const kept = words.slice(0, end === -1 ? MAX_NAME_WORDS : Math.min(end, MAX_NAME_WORDS));
  const first = plainWords(kept[0] ?? '')[0] ?? '';
  if (!first || RELATION.has(first)) return undefined;
  const name = kept.join(' ');
  return looksLikeName(name) ? name : undefined;
}

/** The name to book with: the one given, or the writer's own when that one is someone else's. */
export function bookingName(name: string, scene: NameScene): string | undefined {
  return shouldAskName(name, scene) ? selfStatedName(scene.messages) : name;
}

type NameContext = Pick<ToolContext, 'db' | 'tenantId' | 'contactId' | 'conversationId'>;
const SPOKEN = [MessageAuthor.patient, MessageAuthor.ai, MessageAuthor.human];

/** The contact's name on file and the conversation, in order. */
export function nameScene(context: NameContext): Promise<NameScene> {
  const { db, tenantId, contactId, conversationId } = context;
  return db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: contactId },
      select: { name: true },
    });
    const messages = await tx.message.findMany({
      where: { conversationId, imported: false, deletedAt: null, author: { in: SPOKEN } },
      orderBy: { createdAt: 'asc' },
      select: { author: true, text: true },
    });
    return {
      known: Boolean(contact?.name),
      messages: messages.map((one) => ({
        patient: one.author === MessageAuthor.patient,
        text: one.text ?? '',
      })),
    };
  });
}

export const NAME_NOT_SAID = {
  erro: 'nome_nao_informado',
  instrucao:
    'A pessoa não disse que esse é o nome dela: só salve o nome que ela der como dela ("meu nome é...", "sou a..."). Na dúvida, pergunte como ela se chama.',
} as const;
export const ASK_NAME_FIRST = {
  erro: 'nome_pendente',
  instrucao:
    'Nada foi agendado. Peça o nome da pessoa (o primeiro nome basta) antes de agendar; quando ela disser, chame agendar com esse nome.',
} as const;
