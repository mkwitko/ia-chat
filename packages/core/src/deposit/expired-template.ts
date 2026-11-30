import { TEMPLATE_LANGUAGE, templateParams, type MessageTemplate } from '../reminders/templates.ts';

// H-60 (spec 05): the UTILITY template for a released slot, sent outside the 24 h window on the
// official channel. {{1}} date dd/MM, {{2}} time HH:mm, both in the tenant's timezone.

export const DepositExpiredTemplate = {
  name: 'sinal_vencido',
  language: TEMPLATE_LANGUAGE,
  body: 'O horário de {{1}} às {{2}} foi liberado porque o sinal não foi confirmado a tempo. Se ainda quiser, é só responder por aqui.',
} as const satisfies MessageTemplate;

const DAY_MONTH_LENGTH = 'dd/MM'.length;

export function depositExpiredParams(slot: { startsAt: Date; timezone: string }): [string, string] {
  const [, date = '', time = ''] = templateParams({ ...slot, serviceName: '' });
  return [date.slice(0, DAY_MONTH_LENGTH), time];
}
