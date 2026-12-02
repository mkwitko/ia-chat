import * as z from 'zod';

// Spec 04, "Tom de voz": the owner's answers become the style block of the prompt. H-70 adds
// reply length, own expressions, words never used, signature, outside-hours and booking style.

export const Formality = { formal: 'formal', informal: 'informal' } as const;
export type Formality = (typeof Formality)[keyof typeof Formality];
export const EmojiUse = { never: 'never', sometimes: 'sometimes', often: 'often' } as const;
export const ReplyLength = { short: 'short', explained: 'explained' } as const;
export const SignatureMode = { none: 'none', name: 'name' } as const;
/** `nextBusinessDay`: outside the hours the assistant only says the professional answers then. */
export const OutsideHours = { normal: 'normal', nextBusinessDay: 'next_business_day' } as const;
export type OutsideHours = (typeof OutsideHours)[keyof typeof OutsideHours];
export const BookingInvite = { proactive: 'proactive', onRequest: 'on_request' } as const;

export const TONE_LIMITS = {
  short: 120,
  example: 500,
  examples: 15,
  name: 80,
  words: 20,
  word: 60,
} as const;

const words = z.array(z.string().trim().min(1).max(TONE_LIMITS.word)).max(TONE_LIMITS.words);

export const toneAnswersSchema = z
  .object({
    formality: z.enum(Formality),
    emoji: z.enum(EmojiUse),
    greeting: z.string().trim().max(TONE_LIMITS.short),
    farewell: z.string().trim().max(TONE_LIMITS.short),
    length: z.enum(ReplyLength).default(ReplyLength.short),
    /** Expressions the professional always uses. */
    expressions: words.default([]),
    /** Words the assistant must never write; also checked in the output (validate.ts). */
    neverWords: words.default([]),
    signature: z.enum(SignatureMode).default(SignatureMode.none),
    signatureName: z.string().trim().max(TONE_LIMITS.name).default(''),
    outsideHours: z.enum(OutsideHours).default(OutsideHours.normal),
    bookingInvite: z.enum(BookingInvite).default(BookingInvite.proactive),
  })
  .strict();
export type ToneAnswers = z.infer<typeof toneAnswersSchema>;

/** The original four questions: what the history suggestion proposes. */
export const toneStyleSchema = toneAnswersSchema.pick({
  formality: true,
  emoji: true,
  greeting: true,
  farewell: true,
});

export const DEFAULT_ANSWERS: ToneAnswers = toneAnswersSchema.parse({
  formality: Formality.formal,
  emoji: EmojiUse.never,
  greeting: '',
  farewell: '',
});

/** The stored column as answers; a broken or older value reads as the defaults. */
export function parseToneAnswers(raw: unknown): ToneAnswers {
  const parsed = toneAnswersSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_ANSWERS;
}

const FORMALITY_TEXT = {
  [Formality.formal]:
    'Escreve de forma educada e formal, tratando o paciente por "você" sem gírias.',
  [Formality.informal]: 'Escreve de forma leve e próxima, como numa conversa de WhatsApp.',
} as const;
const EMOJI_TEXT = {
  [EmojiUse.never]: 'Não usa emoji.',
  [EmojiUse.sometimes]: 'Usa emoji de vez em quando, no máximo um por mensagem.',
  [EmojiUse.often]: 'Usa emoji com frequência.',
} as const;
const LENGTH_TEXT = {
  [ReplyLength.short]: 'Responde com mensagens curtas e diretas, uma ideia por vez.',
  [ReplyLength.explained]: 'Responde com mensagens mais explicadas, com o contexto necessário.',
} as const;
const OUTSIDE_HOURS_TEXT = {
  [OutsideHours.normal]: '',
  [OutsideHours.nextBusinessDay]:
    'Fora do horário de atendimento, quando o aviso do estado disser, só informa que o profissional responde no próximo dia útil.',
} as const;
const BOOKING_TEXT = {
  [BookingInvite.proactive]: 'Oferece horários logo, assim que o cliente demonstra interesse.',
  [BookingInvite.onRequest]:
    'Só oferece horários quando a pessoa pedir; antes disso, responde a dúvida e espera.',
} as const;

const quoted = (items: readonly string[]) => items.map((item) => `"${item}"`).join(', ');

/** The text the prompt receives as the professional's tone (professionals.tone_of_voice). */
export function toneText(answers: ToneAnswers): string {
  return [
    FORMALITY_TEXT[answers.formality],
    EMOJI_TEXT[answers.emoji],
    LENGTH_TEXT[answers.length],
    answers.greeting && `Cumprimenta assim: "${answers.greeting}".`,
    answers.farewell && `Despede-se assim: "${answers.farewell}".`,
    answers.expressions.length && `Costuma usar estas expressões: ${quoted(answers.expressions)}.`,
    answers.neverWords.length && `Nunca usa estas palavras: ${quoted(answers.neverWords)}.`,
    signatureText(answers),
    OUTSIDE_HOURS_TEXT[answers.outsideHours],
    BOOKING_TEXT[answers.bookingInvite],
  ]
    .filter(Boolean)
    .join(' ');
}

function signatureText({ signature, signatureName }: ToneAnswers): string {
  if (signature !== SignatureMode.name || !signatureName) return '';
  return `Assina a última linha de cada mensagem com: "${signatureName}".`;
}
