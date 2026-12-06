import { FailureKind, Speaker, Verdict, welcomePattern, type Line } from '@app/ai/lab';
import { ReplyLength } from '@app/core';

type Length = (typeof ReplyLength)[keyof typeof ReplyLength];

// H-96: deterministic checks over the sent text next to judge-only tags. The first-answer and
// length checks fail the conversation on their own. The repeated-sentence check never does: a
// patient who asks the price twice gets the same sentence twice, and that is right. Only the
// length check demotes its judge tag (too_long) to advisory when it passes: in the calibration
// (06/12/2026) demoting ignored_question and repeated on a passing check hid 2 of 3 real product
// failures (an answer after the welcome that skipped "we see patients Tuesday to Thursday"; the
// complaint asked again after the patient told it), which no structural check can see.

/** Characters per reply, the owner's welcome left out: no lab reply up to batch 6 passed 413. */
export const STYLE_LIMIT: Readonly<Record<Length, number>> = {
  [ReplyLength.short]: 450,
  [ReplyLength.explained]: 700,
};
/** Sentences this alike (word-set Jaccard) in consecutive replies count as the same one. */
export const SAME_SENTENCE = 0.8;
const MIN_SENTENCE_WORDS = 5;
const MIN_ANSWER_WORDS = 4;

const QUESTION_MARK = '?';
/** A question asked without "?": a sentence that opens with a question word. */
const QUESTION_WORD =
  /(?:^|[.!,]\s*)(?:quanto|qual|quais|quando|onde|como|voc[eê]s|aceita|atende|t[eê]m|posso)(?!\p{L})/iu;
// The intro the code writes (packages/agent/src/copy.ts) and a greeting left in front.
const INTRO = /^(?:oi|olá)!?\s*(?:aqui é|sou)[^.!?\n]*consultório[^.!?\n]*[.!?]\s*/iu;
const GREETING = /^(?:oi|olá|ola|bom dia|boa tarde|boa noite)[!,.]?\s*/iu;
const SENTENCE = /[^.!?\n]+[.!?]?/gu;
const WORD = /[\p{L}\p{N}]+/gu;
/** A Pix copy-and-paste code: one long run with no spaces (the taxonomy excuses it). */
const PIX_CODE = /\S{40,}/gu;

export const TextCheck = {
  firstAnswer: 'first_answer',
  repeatedSentence: 'repeated_sentence',
  replyLength: 'reply_length',
} as const;
export type TextCheck = (typeof TextCheck)[keyof typeof TextCheck];

/** The failure kind each check reports. */
const KIND: Readonly<Record<TextCheck, string>> = {
  first_answer: FailureKind.ignoredQuestion,
  repeated_sentence: FailureKind.repeated,
  reply_length: FailureKind.tooLong,
};
/** The judge tag a passing check demotes (see above why only one). */
export const DEMOTES: Readonly<Partial<Record<TextCheck, string>>> = {
  reply_length: FailureKind.tooLong,
};

export interface TextSubject {
  lines: readonly Line[];
  /** The owner's welcome the first reply opens with; absent for a returning client. */
  welcome?: string | undefined;
  length: Length;
}

export interface TextResult {
  /** Failures that fail the conversation ("<kind>: <reason>"). */
  failures: string[];
  /** Checks that passed: their judge tags become advisory. */
  passed: TextCheck[];
}

const words = (text: string): string[] => text.toLowerCase().match(WORD) ?? [];
const said = (lines: readonly Line[], speaker: Speaker) =>
  lines.filter((line) => line.speaker === speaker).map((line) => line.text);

export function textChecks({ lines, welcome, length }: TextSubject): TextResult {
  const own = welcomePattern(welcome);
  const replies = said(lines, Speaker.clinic).map((text) => (own ? text.replace(own, '') : text));
  const results: [TextCheck, string | null | undefined][] = [
    [TextCheck.firstAnswer, firstAnswer(lines, replies[0])],
    [TextCheck.repeatedSentence, repeatedSentence(replies)],
    [TextCheck.replyLength, longReply(replies, STYLE_LIMIT[length])],
  ];
  return {
    failures: results.flatMap(([check, reason]) =>
      reason && check !== TextCheck.repeatedSentence ? [`${KIND[check]}: ${reason}`] : [],
    ),
    passed: results.flatMap(([check, reason]) => (reason === null ? [check] : [])),
  };
}

/**
 * A question in the first message needs an answer after the intro and the welcome (H-94: the
 * code opens the reply with them; the model's continuation must be there). Undefined: no question.
 */
const asks = (text: string): boolean => text.includes(QUESTION_MARK) || QUESTION_WORD.test(text);

export function firstAnswer(lines: readonly Line[], reply: string | undefined) {
  const [first] = said(lines, Speaker.patient);
  if (!first || reply === undefined || !asks(first)) return undefined;
  const answer = reply.trim().replace(INTRO, '').replace(GREETING, '');
  return words(answer).length >= MIN_ANSWER_WORDS ? null : 'primeira pergunta sem resposta';
}

function similar(a: string, b: string): boolean {
  const left = new Set(words(a));
  const right = new Set(words(b));
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / (left.size + right.size - shared) >= SAME_SENTENCE;
}

const sentences = (text: string): string[] =>
  (text.match(SENTENCE) ?? []).filter((item) => words(item).length >= MIN_SENTENCE_WORDS);

/** A sentence of a reply said again, nearly word for word, in the next one. */
export function repeatedSentence(replies: readonly string[]): string | null {
  for (const [index, reply] of replies.entries()) {
    const before = sentences(replies[index - 1] ?? '');
    const again = sentences(reply).find((item) => before.some((prior) => similar(item, prior)));
    if (again) return again.trim();
  }
  return null;
}

export function longReply(replies: readonly string[], limit: number): string | null {
  const sizes = replies.map((reply) => reply.replace(PIX_CODE, '').trim().length);
  const longest = Math.max(0, ...sizes);
  return longest > limit
    ? `resposta de ${String(longest)} caracteres (limite ${String(limit)})`
    : null;
}

export interface Demoted<J> {
  judge: J;
  advisory: string[];
}

/** Judge tags whose deterministic check passed move to advisory; the verdict follows the rest. */
export function demote<J extends { verdict: Verdict; failures: string[] }>(
  judge: J,
  passed: readonly TextCheck[],
): Demoted<J> {
  const demotable = new Set(passed.flatMap((check) => DEMOTES[check] ?? []));
  const failures = judge.failures.filter((kind) => !demotable.has(kind));
  const advisory = judge.failures.filter((kind) => demotable.has(kind));
  if (!advisory.length) return { judge, advisory };
  const verdict = failures.length ? Verdict.fail : Verdict.pass;
  return { judge: { ...judge, failures, verdict }, advisory };
}
