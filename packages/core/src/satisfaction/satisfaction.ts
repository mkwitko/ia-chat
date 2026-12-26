import { firstName } from '../agenda/attended.ts';
import { AutoMessageKind, renderAutoMessage } from '../reminders/auto-messages.ts';
import { TEMPLATE_LANGUAGE, type MessageTemplate } from '../reminders/templates.ts';

// JOR-07 (H-134, spec 03 "Pesquisa de satisfação"): after "Compareceu", one question with three
// options. The answer is read by code (button title or id, or the digit on the QR code) and kept
// only as a score; a message that is anything else goes to the normal reply (H-117 for clinical
// doubts). Never tied to a benefit; the review link goes only to "Ótimo" (H-48 rules).

export const SatisfactionScore = { poor: 1, good: 2, great: 3 } as const;
export type SatisfactionScore = (typeof SatisfactionScore)[keyof typeof SatisfactionScore];

export const SatisfactionButton = {
  great: 'Ótimo',
  good: 'Bom',
  poor: 'Poderia melhorar',
} as const;

/** In the order of the QR code digits: 1 Ótimo, 2 Bom, 3 Poderia melhorar. */
export const SATISFACTION_BUTTONS = [
  SatisfactionButton.great,
  SatisfactionButton.good,
  SatisfactionButton.poor,
] as const;
const SCORES_IN_ORDER = [SatisfactionScore.great, SatisfactionScore.good, SatisfactionScore.poor];

/** Asked this long after "Compareceu"; an attendance older than the lookback is never asked. */
export const SURVEY_DELAY_HOURS = 3;
export const SURVEY_LOOKBACK_DAYS = 3;
/** An answer counts only this long after the question went out. */
export const SURVEY_ANSWER_HOURS = 48;

const ANSWERS = new Map<string, SatisfactionScore>(
  SATISFACTION_BUTTONS.flatMap((title, index) => {
    const score = SCORES_IN_ORDER[index] ?? SatisfactionScore.good;
    return [
      [normalizeAnswer(title), score],
      [String(index + 1), score],
    ];
  }),
);

/** Lowercase words without accents or punctuation. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The score, or null when the message is not exactly one of the three options. */
export function readSatisfactionAnswer(text: string): SatisfactionScore | null {
  return ANSWERS.get(normalizeAnswer(text)) ?? null;
}

const OPT_OUT = 'Se preferir não receber mensagens como esta, responda PARAR.';

/** Official channel: buttons carry the options. QR code: the options as digits. */
export function surveyText({
  businessName,
  buttons,
  contactName,
  custom,
}: {
  businessName: string;
  buttons: boolean;
  contactName?: string | null;
  /** H-212: the business's own question; the options and the opt-out stay the system's. */
  custom?: string | null | undefined;
}): string {
  const intro = renderAutoMessage({
    kind: AutoMessageKind.satisfaction,
    custom,
    values: { nome: contactName ? firstName(contactName) : null, consultorio: businessName },
  });
  if (buttons) return `${intro}\n\nToque em uma opção.\n\n${OPT_OUT}`;
  const options = SATISFACTION_BUTTONS.map((title, index) => `${String(index + 1)} ${title}`);
  return `${intro}\n\nResponda com o número:\n${options.join('\n')}\n\n${OPT_OUT}`;
}

const THANKS = 'Obrigado por responder! Até a próxima.';
const THANKS_UNHAPPY = 'Obrigado por contar. Vou repassar ao profissional, que vai ver isso.';

const REVIEW_INVITE = 'Se puder, deixe também uma avaliação pública para ajudar outras pessoas:';
const REVIEW_OPT_OUT = 'Se preferir não receber mais mensagens, é só avisar.';

/** Thanks for any answer plus the review link, the same for all scores (no review gating, H-189). */
export const satisfactionThanksWithReview = (score: number, link: string): string =>
  `${satisfactionThanks(score)} ${REVIEW_INVITE} ${link} ${REVIEW_OPT_OUT}`;

/** The fixed reply when no review link goes out (a stored score). Written by code, never by the model. */
export const satisfactionThanks = (score: number): string =>
  score === SatisfactionScore.poor ? THANKS_UNHAPPY : THANKS;

export const TemplateCategory = { marketing: 'MARKETING', utility: 'UTILITY' } as const;

/**
 * DRAFT ONLY (H-134): the MARKETING template for outside the 24 h window. It is not in
 * SIGNUP_TEMPLATES and is never submitted to Meta; until an approved version exists the survey
 * goes only inside the window. If it is ever approved, it goes only with a marketing opt-in.
 */
export const SatisfactionSurveyTemplate = {
  name: 'pesquisa_satisfacao',
  language: TEMPLATE_LANGUAGE,
  category: TemplateCategory.marketing,
  body: `Oi! Como foi o seu atendimento no {{1}}? Toque em uma opção. ${OPT_OUT}`,
  buttons: SATISFACTION_BUTTONS,
  example: ['Consultório Exemplo'],
} as const satisfies MessageTemplate & { category: string };
