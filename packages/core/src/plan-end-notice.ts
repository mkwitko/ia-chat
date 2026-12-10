import type { EmailMessage } from './trial/email-types.ts';
import { PLAN_END_WARNING_DAYS } from './plan-term.ts';

// H-183: the owner of a courtesy plan is told 7 days before, 1 day before and at the end date.
// Texts for the professional, in Brazilian Portuguese. No health data, no patient names.

const MS_PER_DAY = 86_400_000;
const LAST_DAY = 1;
const DISPLAY_LOCALE = 'pt-BR';
const DISPLAY_TZ = 'America/Sao_Paulo';

export const PlanEndNotice = { week: 'week', day: 'day', ended: 'ended' } as const;
export type PlanEndNotice = (typeof PlanEndNotice)[keyof typeof PlanEndNotice];

/** The notice this end date calls for now (the latest one reached), or null while far away. */
export function planEndStage(endsAt: Date | null, now: Date): PlanEndNotice | null {
  if (!endsAt) return null;
  const left = endsAt.getTime() - now.getTime();
  if (left <= 0) return PlanEndNotice.ended;
  if (left <= LAST_DAY * MS_PER_DAY) return PlanEndNotice.day;
  return left <= PLAN_END_WARNING_DAYS * MS_PER_DAY ? PlanEndNotice.week : null;
}

/** dd/mm/aaaa in the Brazilian zone. */
export const formatPlanEnd = (date: Date): string =>
  new Intl.DateTimeFormat(DISPLAY_LOCALE, { timeZone: DISPLAY_TZ }).format(date);

export const PlanEndCopy = {
  endedTitle: 'Seu plano terminou e o assistente parou de responder',
  endedBody: 'Para reativar, fale com a gente. Seus dados continuam guardados.',
  soonTitle: 'Seu plano está perto do fim',
  soonBody: (endsOn: string) =>
    `Seu plano vai até ${endsOn}. Depois disso o assistente para de responder seus clientes.`,
} as const;

const REACTIVATE =
  'Para reativar ou renovar, responda este e-mail ou fale com a gente pelo painel.';

export interface PlanEndEmail {
  to: string;
  stage: PlanEndNotice;
  /** Already formatted (dd/mm/aaaa). */
  endsOn: string;
}

export function planEndEmail({ to, stage, endsOn }: PlanEndEmail): EmailMessage {
  if (stage === PlanEndNotice.ended)
    return {
      to,
      subject: PlanEndCopy.endedTitle,
      text: `O seu plano terminou em ${endsOn} e o assistente não responde mais os seus clientes. Seus dados continuam guardados.\n\n${REACTIVATE}`,
    };
  return {
    to,
    subject: PlanEndCopy.soonTitle,
    text: `${PlanEndCopy.soonBody(endsOn)}\n\n${REACTIVATE}`,
  };
}
