import type { AutoMessageView, AutoMessagesView } from './auto-messages-api';

const BRACES = /\{([^{}]*)\}/g;

/** The same rule as `renderAutoMessage`: an own text that says how to confirm needs no line. */
const SAYS_HOW = /\bconfirmar\b/i;

/** Fills {nome}, {data}... with the example values; an unknown name is left as typed. */
export function fillExamples(text: string, examples: Record<string, string>): string {
  return text.replace(BRACES, (whole, key: string) => examples[key] ?? whole);
}

/** The text the patient reads inside the 24 h window: own text or default, then the system lines. */
export function previewOf(
  message: AutoMessageView,
  input: { text?: string; examples: Record<string, string> },
): string {
  const text = [input.text?.trim(), message.custom, message.defaultText].find(Boolean) ?? '';
  const answered = Boolean(message.buttons) || (message.asksToConfirm && SAYS_HOW.test(text));
  const lines = [
    fillExamples(text, input.examples),
    answered ? null : message.answerLine,
    message.optOutLine,
  ];
  return lines.filter(Boolean).join('\n\n');
}

export const messageOf = (view: AutoMessagesView, kind: string) =>
  view.messages.find((item) => item.kind === kind);

/** A chip adds its placeholder at the end, after a space when the text does not end in one. */
export function withPlaceholder(text: string, name: string): string {
  const gap = text.length === 0 || /\s$/.test(text) ? '' : ' ';
  return `${text}${gap}{${name}}`;
}
