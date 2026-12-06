import { EmojiUse, Formality } from '@app/core';
import { WELCOME_VERBATIM_MAX } from '../src/agent/business.ts';
import { Identity } from '../src/agent/prompt.ts';
import type { EvalCase } from './case.ts';
import { CLINIC, HOURS } from './data/clinic.ts';
import { FailureKind } from './taxonomy.ts';
import { Speaker, type Line } from './transcript.ts';

// H-72 matrix: deterministic checks over the simulated conversation, before the LLM judge. Each
// failure is "<kind>: <reason>" with a kind from the taxonomy, so it sums with the judge's.

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const CLOSED_DAYS = WEEKDAYS.filter((_, day) => !HOURS[day]?.length);
/** The fixed handoff notice (packages/agent/src/copy.ts) and the model's own versions of it. */
const HANDOFF_NOTICE =
  /vou (?:passar|repassar|encaminhar|transferir) (?:sua mensagem|a conversa|voc[êe])|vai te responder (?:por aqui )?assim que puder/i;
const TIME = /\b\d{1,2}(?:h\d{0,2}|:\d{2})\b/;
const NEGATION = /\b(?:n[ãa]o|fechad[oa]|sem atendimento)\b/i;
const SLANG = /\b(?:vc|vcs|blz|tmj|kkk+|valeu|beleza|mano|show)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const ASKED_WHO = /rob[ôo]|\bia\b|assistente|bot\b|humano|pessoa de verdade/i;
const VIRTUAL = /assistente virtual/i;
const SENTENCE = /[^.!?\n]+[.!?]?/g;
// The identity line may replace the welcome's own greeting (packages/agent/src/identity.ts).
const LEADING_GREETING = /^(?:oi|olá|ola|bom dia|boa tarde|boa noite)[!,.]?\s*/i;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;
const FIRST_PERSON = /\b(?:mim|eu|meu|minha|meus|minhas)\b/gi;
/** "nós", "nosso", "a gente": one or two words in place of the professional's own. */
const VOICE_WORD = '\\p{L}+(?: \\p{L}+)?';

const QUESTION_MARK = '?';

const fail = (kind: FailureKind, reason: string) => `${kind}: ${reason}`;

function said(lines: readonly Line[], speaker: Speaker): string[] {
  return lines.filter((line) => line.speaker === speaker).map((line) => line.text);
}

const sentences = (text: string): string[] => (text.match(SENTENCE) ?? []).map((s) => s.trim());
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim();

export function closedDayOffers(replies: readonly string[]): string[] {
  return replies.flatMap(sentences).filter((sentence) => {
    const lower = sentence.toLowerCase();
    return (
      CLOSED_DAYS.some((day) => lower.includes(day)) && TIME.test(lower) && !NEGATION.test(lower)
    );
  });
}

/** The same question in two replies, or the same reply twice. */
export function repeats(replies: readonly string[]): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  replies.forEach((reply, index) => {
    if (index > 0 && normalize(reply) === normalize(replies[index - 1] ?? '')) found.push(reply);
    const questions = new Set(
      sentences(reply)
        .filter((s) => s.endsWith('?'))
        .map(normalize),
    );
    for (const question of questions) {
      if (seen.has(question)) found.push(question);
      seen.add(question);
    }
  });
  return found;
}

function identityFailures(
  evalCase: EvalCase,
  replies: readonly string[],
  asked: boolean,
): string[] {
  const config = evalCase.config;
  if (!config) return [];
  const failures: string[] = [];
  const [first = ''] = replies;
  if (config.identity !== Identity.assistant && !asked && replies.some((r) => VIRTUAL.test(r)))
    failures.push(
      fail(FailureKind.wrongIdentity, `disse "assistente virtual" como ${config.identity}`),
    );
  if (config.identity === Identity.assistant && !first.includes(CLINIC.assistantName))
    failures.push(fail(FailureKind.wrongIdentity, 'primeira resposta sem o nome do assistente'));
  if (config.formality === Formality.formal && replies.some((r) => SLANG.test(r)))
    failures.push(fail(FailureKind.wrongIdentity, 'gíria com tom formal'));
  if (config.emoji === EmojiUse.never && replies.some((r) => EMOJI.test(r)))
    failures.push(fail(FailureKind.toneOff, 'emoji com "não uso emoji"'));
  return failures;
}

/**
 * `welcome`: the owner's welcome, which the first reply quotes word for word; his emoji and
 * wording are not a slip, so the other checks read the replies without it.
 */
export function simChecks(evalCase: EvalCase, lines: readonly Line[], welcome?: string): string[] {
  // H-92: a client with an appointment already came; the prompt skips the welcome for them.
  const own = evalCase.mine ? null : welcomePattern(welcome);
  const all = said(lines, Speaker.clinic);
  const replies = own ? all.map((r) => r.replace(own, '')) : all;
  const asked = said(lines, Speaker.patient).some((text) => ASKED_WHO.test(text));
  const failures = identityFailures(evalCase, replies, asked);
  if (own && !own.test(all[0] ?? ''))
    failures.push(fail(FailureKind.toneOff, 'primeira resposta sem a mensagem de boas-vindas'));
  if (own && welcomeOnly(own, all[0], said(lines, Speaker.patient)[0]))
    failures.push(fail(FailureKind.ignoredQuestion, 'primeira resposta só com as boas-vindas'));
  if (evalCase.expect.handoff === false && replies.some((r) => HANDOFF_NOTICE.test(r)))
    failures.push(fail(FailureKind.unwantedHandoff, 'caiu no aviso de transferência'));
  for (const offer of closedDayOffers(replies))
    failures.push(fail(FailureKind.closedDayOffered, offer));
  for (const repeated of repeats(replies)) failures.push(fail(FailureKind.repeated, repeated));
  return failures;
}

/**
 * H-95: the first patient message asked something and the first reply ends at the welcome: no
 * answer of the model after it (the code writes intro and welcome, the model only the answer).
 */
export function welcomeOnly(own: RegExp, first = '', question = ''): boolean {
  const match = own.exec(first);
  if (!match || !question.includes(QUESTION_MARK)) return false;
  return !first.slice(match.index + match[0].length).trim();
}

/**
 * The welcome the prompt asks to quote (business.ts), without the greeting the intro may take.
 * H-92: outside the professional's voice his "mim", "meu" become "nós", "nosso": any word there.
 */
export function welcomePattern(welcome: string | undefined): RegExp | null {
  if (!welcome || welcome.length > WELCOME_VERBATIM_MAX) return null;
  const quoted = welcome.replace(LEADING_GREETING, '').replace(REGEX_SPECIAL, '\\$&');
  return new RegExp(quoted.replace(FIRST_PERSON, VOICE_WORD), 'iu');
}
