import { spokenTexts } from '@app/agent';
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

/**
 * H-118: every word of the name is in what the person wrote ("Márcia" from "Marcia"). Nothing
 * written to compare with (no stored message): nothing to refuse.
 */
export function nameSaid(name: string, patient: readonly string[]): boolean {
  if (patient.length === 0) return true;
  const said = new Set(patient.flatMap(plainWords));
  const words = plainWords(name);
  return words.length > 0 && words.every((word) => said.has(word));
}

const NAME_WORD = /\bnome\b/i;

interface NameScene {
  /** The contact already has a name on file. */
  known: boolean;
  patient: readonly string[];
  assistant: readonly string[];
}

/** H-118: booking with a name nobody gave nor was asked for: ask it first. */
export function shouldAskName(name: string, scene: NameScene): boolean {
  if (scene.known || scene.assistant.some((text) => NAME_WORD.test(text))) return false;
  return !nameSaid(name, scene.patient);
}

type NameContext = Pick<ToolContext, 'db' | 'tenantId' | 'contactId' | 'conversationId'>;

/** The contact's name on file and what was said in the conversation. */
export function nameScene(context: NameContext): Promise<NameScene> {
  const { db, tenantId, contactId, conversationId } = context;
  return db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.findFirst({
      where: { id: contactId },
      select: { name: true },
    });
    return { known: Boolean(contact?.name), ...(await spokenTexts(tx, conversationId)) };
  });
}

export const NAME_NOT_SAID = {
  erro: 'nome_nao_informado',
  instrucao: 'A pessoa não escreveu esse nome: só salve o nome que ela disser.',
} as const;
export const ASK_NAME_FIRST = {
  erro: 'nome_pendente',
  instrucao:
    'Nada foi agendado. Peça o nome completo da pessoa antes de agendar; quando ela disser, chame agendar com esse nome.',
} as const;
