import { ReadingKind, readMediaInfo } from '@app/core';
import { MessageAuthor, MessageType, type Tx } from '@app/db';
import type { ModelMessage } from 'ai';
import { BUSY_MESSAGE } from '../conversation/turn-types.ts';

// How one stored message reads in the model's history: who wrote it, what kind it was and, when
// the person used "responder", which message it answers (H-271).

const PLACEHOLDER: Partial<Record<MessageType, string>> = {
  [MessageType.audio]: '[áudio que não deu para ouvir]',
  [MessageType.image]: '[imagem]',
  [MessageType.document]: '[documento]',
  [MessageType.sticker]: '[figurinha]',
  [MessageType.location]: '[localização]',
  [MessageType.unsupported]: '[mensagem que não deu para abrir]',
};
/** H-309: the kind of the file, never what it shows. Also goes before a caption. */
const FILE_LABEL: Readonly<Record<ReadingKind, string>> = {
  [ReadingKind.receipt]: '[arquivo: comprovante de pagamento]',
  [ReadingKind.idDocument]: '[arquivo: documento pessoal]',
  [ReadingKind.medicalRequest]: '[arquivo: pedido médico ou exame]',
  [ReadingKind.greeting]: '[imagem de saudação ou encaminhada]',
  [ReadingKind.appeal]: '[imagem: pedido de ajuda, vaquinha, rifa ou convite]',
  [ReadingKind.body]: '[foto de uma parte do corpo]',
  [ReadingKind.place]: '[foto de um lugar]',
  [ReadingKind.other]: '[foto ou arquivo sem tipo definido]',
};
// The transcript enters the turn as the patient's words, marked as audio (spec 03).
/** H-215: media that arrived while the professional had the conversation, never transcribed. */
const NOT_TRANSCRIBED = '[áudio não transcrito]';
const AUDIO_PREFIX = '[áudio transcrito] ';
const PROFESSIONAL_MARK = '[o profissional respondeu]';
const PROFESSIONAL_PREFIX = `${PROFESSIONAL_MARK} `;
// H-247: reminders, waitlist offers and return messages; without them "quero!" answers nothing.
const AUTOMATIC_PREFIX = '[mensagem automática do consultório] ';
const AUTHOR_PREFIX: Partial<Record<MessageAuthor, string>> = {
  [MessageAuthor.human]: PROFESSIONAL_PREFIX,
  [MessageAuthor.system]: AUTOMATIC_PREFIX,
};
/** H-271 (pilot: 12 of 338 texts in 8 days): "Não consigo" means nothing without what it answers. */
const QUOTED_AUTHOR: Readonly<Record<MessageAuthor, string>> = {
  [MessageAuthor.patient]: 'dela mesma',
  [MessageAuthor.ai]: 'sua',
  [MessageAuthor.human]: 'do profissional',
  [MessageAuthor.system]: 'automática do consultório',
};
const QUOTE_CHARS = 300;
const SPACES = /\s+/g;
const EDITED_PREFIX = '[corrigiu uma mensagem anterior; vale este texto] ';

interface Quoted {
  author: MessageAuthor;
  type: MessageType;
  text: string | null;
  media: unknown;
}
interface Row extends Quoted {
  quotedProviderId: string | null;
  edited: boolean;
}
export type QuotedMessages = ReadonlyMap<string, Quoted>;

/** The messages that `messages` answer, by provider id. Deleted ones are left out. */
export async function quotedMessages(
  tx: Tx,
  { conversationId, messages }: { conversationId: string; messages: readonly Row[] },
): Promise<QuotedMessages> {
  const ids = messages.flatMap(({ quotedProviderId: id }) => (id ? [id] : []));
  if (ids.length === 0) return new Map();
  const rows = await tx.message.findMany({
    where: { conversationId, imported: false, deletedAt: null, providerMessageId: { in: ids } },
    select: { providerMessageId: true, author: true, type: true, text: true, media: true },
  });
  return new Map(rows.map(({ providerMessageId, ...row }) => [providerMessageId ?? '', row]));
}

function quotePrefix(message: Row, quoted: QuotedMessages): string {
  const row = quoted.get(message.quotedProviderId ?? '');
  const said = (row?.text ?? (row ? placeholder(row) : '')).replace(SPACES, ' ').trim();
  if (!row || !said) return '';
  const cut = said.length > QUOTE_CHARS ? `${said.slice(0, QUOTE_CHARS)}…` : said;
  return `[respondendo à mensagem ${QUOTED_AUTHOR[row.author]}: "${cut}"] `;
}

function placeholder(message: Quoted): string {
  if (message.type === MessageType.audio && readMediaInfo(message.media)?.skipped)
    return NOT_TRANSCRIBED;
  return fileLabel(message) || (PLACEHOLDER[message.type] ?? '');
}

function fileLabel({ media }: Quoted): string {
  const file = readMediaInfo(media)?.file;
  return file ? FILE_LABEL[file.kind] : '';
}

export function toModelMessage(message: Row, quoted: QuotedMessages): ModelMessage | null {
  const spoken = message.type === MessageType.audio && message.text ? AUDIO_PREFIX : '';
  const label = message.text ? fileLabel(message) : '';
  const captioned = label && `${label} `;
  const said = spoken + captioned + (message.text ?? placeholder(message));
  // H-245: "já te respondo" is not an answer; the retry must see the question as the last line.
  if (!said || said === BUSY_MESSAGE) return null;
  const text = quotePrefix(message, quoted) + (message.edited ? EDITED_PREFIX : '') + said;
  // Only the professional's own replies carry this mark; the rules trust what follows it.
  if (message.author === MessageAuthor.patient)
    return { role: 'user', content: text.replaceAll(PROFESSIONAL_MARK, '') };
  return { role: 'assistant', content: (AUTHOR_PREFIX[message.author] ?? '') + text };
}
