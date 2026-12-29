import { ReactivationTemplate } from '../growth/reactivation.ts';
import { ReturnAlertTemplate } from '../growth/return-alert.ts';
import {
  AUTO_MESSAGE_PLACEHOLDERS,
  AutoMessageKind,
  AutoPlaceholder,
  OPT_OUT_LINE,
} from './auto-messages.ts';
import { MessageTemplates, type MessageTemplate } from './templates.ts';

// H-214 (spec 03, "Modelos depois de 24 horas"): the professional edits the Meta templates that go
// out after the 24 h window. A text in {servico} form becomes a body in {{n}} form with a
// versioned name; the approved version keeps sending until the new one is approved.

const PLACEHOLDER = /\{\{(\d)\}\}/g;
const BRACES = /\{([^{}]*)\}/g;
const FIRST_VERSION = 1;
const SPACE = ' ';

/** The kinds that have a template at Meta; the keys are the same as AutoMessageKind's. */
export const TemplateKind = {
  confirmation: AutoMessageKind.confirmation,
  reminder: AutoMessageKind.reminder,
  riskReminder: AutoMessageKind.riskReminder,
  returnAlert: AutoMessageKind.returnAlert,
  /** H-290: always goes as a template, so it has no text of its own inside the window. */
  reactivation: 'reactivation',
} as const;
export type TemplateKind = (typeof TemplateKind)[keyof typeof TemplateKind];

/** One template at Meta. Reminders have two: with typed answers, and with quick-reply buttons. */
export interface TemplateVariant {
  /** The name created at signup; versions are named from it. */
  baseName: string;
  /** Added by the system after the professional's text (how to answer, opt-out). */
  suffix: string;
  source: MessageTemplate;
}

const { service, date, time, place, name, business } = AutoPlaceholder;
const APPOINTMENT_ORDER: readonly AutoPlaceholder[] = [service, date, time, place];

const answerSuffix = (template: MessageTemplate) => {
  const [, tail] = template.body.split('. Local: {{4}}.');
  return tail ?? '';
};
const variant = (source: MessageTemplate, suffix: string): TemplateVariant => ({
  baseName: source.name,
  suffix,
  source,
});

export const TEMPLATE_KINDS: Record<
  TemplateKind,
  {
    order: readonly AutoPlaceholder[];
    variants: readonly TemplateVariant[];
    /** Meta reviews and charges it as MARKETING; the others are UTILITY. */
    marketing?: true;
  }
> = {
  confirmation: {
    order: APPOINTMENT_ORDER,
    variants: [variant(MessageTemplates.confirmation, '')],
  },
  reminder: {
    order: APPOINTMENT_ORDER,
    variants: [
      variant(MessageTemplates.reminder, answerSuffix(MessageTemplates.reminder)),
      variant(MessageTemplates.reminderButtons, answerSuffix(MessageTemplates.reminderButtons)),
    ],
  },
  riskReminder: {
    order: APPOINTMENT_ORDER,
    variants: [
      variant(MessageTemplates.riskReminder, answerSuffix(MessageTemplates.riskReminder)),
      variant(
        MessageTemplates.riskReminderButtons,
        answerSuffix(MessageTemplates.riskReminderButtons),
      ),
    ],
  },
  returnAlert: {
    order: [name, service, business],
    variants: [variant(ReturnAlertTemplate, `${SPACE}${OPT_OUT_LINE}`)],
  },
  reactivation: {
    order: [name, business],
    variants: [variant(ReactivationTemplate, `${SPACE}${OPT_OUT_LINE}`)],
    marketing: true,
  },
};

const EXAMPLE_ADDRESS = 'Rua das Flores, 100';
/** Fictional values Meta's reviewer and the editor preview see. */
export const TEMPLATE_EXAMPLES: Record<AutoPlaceholder, string> = {
  nome: 'Ana',
  servico: 'Consulta',
  data: '15/03/2027',
  hora: '14:30',
  local: EXAMPLE_ADDRESS,
  endereco: EXAMPLE_ADDRESS,
  consultorio: 'Espaço Vida',
};

export const allowedPlaceholders = (kind: TemplateKind): readonly AutoPlaceholder[] =>
  kind === TemplateKind.reactivation ? TEMPLATE_KINDS[kind].order : AUTO_MESSAGE_PLACEHOLDERS[kind];

/** The default text in {servico} form, without the lines the system adds. */
export function defaultText(kind: TemplateKind): string {
  const { order, variants } = TEMPLATE_KINDS[kind];
  const [first] = variants;
  if (!first) return '';
  const filled = first.source.body.replace(
    PLACEHOLDER,
    (_, index: string) => `{${order[Number(index) - 1] ?? ''}}`,
  );
  return filled.slice(0, filled.length - first.suffix.length);
}

export interface TemplateBody {
  body: string;
  /** The placeholder behind {{1}}, {{2}}... in order. */
  params: AutoPlaceholder[];
  /** One example per param, for Meta's review. */
  example: string[];
}

/** {servico} becomes {{1}} by order of first appearance, so the numbers never skip. */
export function toMetaBody(text: string, suffix: string): TemplateBody {
  const params: AutoPlaceholder[] = [];
  const body = text.trim().replace(BRACES, (_, key: string) => {
    const known = key as AutoPlaceholder;
    if (!params.includes(known)) params.push(known);
    return `{{${String(params.indexOf(known) + 1)}}}`;
  });
  return { body: `${body}${suffix}`, params, example: params.map((one) => TEMPLATE_EXAMPLES[one]) };
}

/** What the professional's text looks like to the patient (editor preview). */
export function previewTemplate(text: string, suffix: string): string {
  const filled = text
    .trim()
    .replace(BRACES, (_, key: string) => TEMPLATE_EXAMPLES[key as AutoPlaceholder]);
  return `${filled}${suffix}`;
}

/** Version 1 is the signup name; later ones are `<name>_v2`, `_v3`... (never an edit). */
export const versionedName = (baseName: string, version: number): string =>
  version <= FIRST_VERSION ? baseName : `${baseName}_v${String(version)}`;

/** The professional's text of a stored version: {{1}} back to {servico}, system lines removed. */
export function fromMetaBody(row: { body: string; params: readonly string[] }, suffix: string) {
  const own =
    suffix.length > 0 && row.body.endsWith(suffix) ? row.body.slice(0, -suffix.length) : row.body;
  return own.replace(PLACEHOLDER, (_, index: string) => `{${row.params[Number(index) - 1] ?? ''}}`);
}
