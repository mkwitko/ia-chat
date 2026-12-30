import { TemplateCopy as Copy } from './template-copy';
import { TemplateState, type TemplateMessage } from './template-api';

/** The kind that only exists as a template (H-290). */
export const REACTIVATION = 'reactivation';

const BRACES = /\{([^{}]*)\}/g;
const REASON_SEPARATOR = ',';

export const ChipTone = { good: 'good', waiting: 'waiting', bad: 'bad' } as const;
export type ChipTone = (typeof ChipTone)[keyof typeof ChipTone];

export interface Chip {
  tone: ChipTone;
  label: string;
}

/** The invitation is the one template signup does not create: it goes out once one is approved. */
export const hasApproved = ({ kind, custom }: TemplateMessage): boolean =>
  kind !== REACTIVATION || custom;

/** The status chips of one message: the version in use, and the newer one if there is. */
export function chipsOf(message: TemplateMessage): Chip[] {
  const chips: Chip[] = [
    hasApproved(message)
      ? { tone: ChipTone.good, label: Copy.chip.current }
      : { tone: ChipTone.waiting, label: Copy.chip.none },
  ];
  const { attempt } = message;
  if (!attempt) return chips;
  if (attempt.status === TemplateState.pending)
    return [...chips, { tone: ChipTone.waiting, label: Copy.chip.pending }];
  if (attempt.status === TemplateState.paused)
    return [...chips, { tone: ChipTone.bad, label: Copy.chip.paused }];
  const why = Copy.rejectedReasons[attempt.reason ?? ''] ?? Copy.rejectedFallback;
  return [...chips, { tone: ChipTone.bad, label: Copy.chip.rejected(why) }];
}

/** The text with the example values, then the line the system adds. */
export function previewOf(input: {
  text: string;
  systemLine: string | null;
  examples: Record<string, string>;
}): string {
  const filled = input.text
    .trim()
    .replace(BRACES, (whole, key: string) => input.examples[key] ?? whole);
  return input.systemLine ? `${filled} ${input.systemLine}` : filled;
}

/** What goes out now, with the example values. */
export const templatePreview = (message: TemplateMessage, examples: Record<string, string>) =>
  previewOf({ text: message.currentText, systemLine: message.systemLine, examples });

/** pt-BR sentences for the codes the server answers (`reason` of a 422). */
export function problemLines(reason: string | undefined): string[] {
  return (reason ?? '')
    .split(REASON_SEPARATOR)
    .map((code) => Copy.problems[code])
    .filter((line): line is string => Boolean(line));
}

/** The editor starts from the newer text when it was refused, else from what is in use. */
export const startText = (message: TemplateMessage): string =>
  message.attempt?.status === TemplateState.rejected ? message.attempt.text : message.currentText;

export const canCancel = (message: TemplateMessage): boolean =>
  message.attempt?.status === TemplateState.pending;

/** "Voltar ao padrão" has nothing to do when the default already goes out. */
export const canReset = (message: TemplateMessage): boolean =>
  message.custom && !canCancel(message);
