import { centsToInput } from '@/lib/money';
import { businessText } from './business-text';
import { PLACE_TEMPLATES } from './place-templates';
import { cents } from './service-fields';
import {
  changedSettings,
  setting,
  settingChecks,
  settingField,
  settingsTemplate,
  settingText,
} from './setting-fields';
import { listOf } from './template-model';
import { FieldKind, type Field, type Template } from './template-types';

// H-291: Dados do consultório.

const MAX_SHORT = 120;
const MAX_URL = 300;
const MAX_TEXT = 600;
const MAX_NOTICE_HOURS = 168;
const MINUTES = 60;
const HOME = 'home';
const USAGE_CAP = 'usageCap';
const HTTP = /^https?:\/\//i;

const LINKS: ReadonlySet<string> = new Set(['website', 'reviewLink']);
const CONTACT = [
  settingText('phone', 'Telefone (opcional)', { max: MAX_SHORT }),
  settingText('website', 'Site (opcional)', { max: MAX_URL }),
  settingText('social', 'Instagram (opcional)', { max: MAX_URL }),
  settingText('otherSocial', 'Outras redes (opcional)', { max: MAX_URL }),
  settingText('reviewLink', 'Link de avaliação no Google (opcional)', { max: MAX_URL }),
];
/** "exemplo.com.br" is how people write a site. */
const linked = (id: string, value = ''): string =>
  LINKS.has(id) && value.trim() && !HTTP.test(value.trim()) ? `https://${value.trim()}` : value;
const contact: Template = {
  id: 'business-contact',
  label: 'Mudar nome, telefone, site ou redes',
  fields: [
    {
      id: 'name',
      label: 'Nome do consultório',
      kind: FieldKind.text,
      max: MAX_SHORT,
      start: ({ business }) => business.name,
    },
    ...CONTACT,
  ],
  build: (values, options) => {
    const name = (values.name ?? '').trim();
    const typed = Object.fromEntries(CONTACT.map(({ id }) => [id, linked(id, values[id])]));
    return [
      ...(name === options.business.name ? [] : [{ kind: 'profile', field: 'name', value: name }]),
      ...changedSettings(CONTACT, typed, options),
    ];
  },
};

const payments = settingsTemplate({
  id: 'payment-methods',
  label: 'Escolher formas de pagamento',
  fields: [settingChecks('paymentMethods', 'Você aceita')],
});
const insurance = settingsTemplate({
  id: 'insurance',
  label: 'Falar de convênio e recibo',
  fields: [
    settingText('insurances', 'Convênios que aceita (opcional)', { max: MAX_TEXT }),
    settingField('privateOnly', 'Atende só particular'),
    settingField('reimbursementReceipt', 'Dá recibo para reembolso'),
  ],
});
const formats = settingsTemplate({
  id: 'service-formats',
  label: 'Dizer onde eu atendo',
  fields: [
    settingChecks('serviceFormats', 'Você atende'),
    settingText('homeArea', 'Região do atendimento em casa (opcional)', {
      max: MAX_SHORT,
      when: (_, { serviceFormats }) => listOf(serviceFormats).includes(HOME),
    }),
  ],
});

const NOTICE: Field = {
  id: 'notice',
  label: 'Com quantas horas de antecedência a pessoa pode cancelar?',
  kind: FieldKind.number,
  min: 0,
  max: MAX_NOTICE_HOURS,
  start: ({ business }) => String(Math.round(business.cancelNoticeMinutes / MINUTES)),
};
const POLICY = settingText('cancellationPolicy', 'Regra de cancelamento e falta (opcional)', {
  kind: FieldKind.long,
  max: MAX_TEXT,
});
const MOVE_NOTICE = settingField('rescheduleNotice', 'Até quando a pessoa pode remarcar?');
const LATE_MOVE = settingField('lateMove', 'E se pedirem em cima da hora, depois desse prazo?');
const cancellation: Template = {
  id: 'cancellation',
  label: 'Mudar a regra de cancelar e remarcar',
  fields: [NOTICE, MOVE_NOTICE, LATE_MOVE, POLICY],
  build: (values, options) => {
    const same = values.notice === NOTICE.start?.(options, values);
    const minutes = String(Number(values.notice) * MINUTES);
    return [
      ...(same ? [] : [{ kind: 'profile', field: 'cancel_notice_minutes', value: minutes }]),
      ...changedSettings([MOVE_NOTICE, LATE_MOVE, POLICY], values, options),
    ];
  },
};

const cap: Template = {
  id: 'usage-cap',
  label: 'Limitar o gasto extra do mês',
  fields: [
    {
      id: USAGE_CAP,
      label: 'Limite (opcional)',
      hint: 'Sem valor, não há limite. Ao chegar nele, o assistente para de responder até o mês virar.',
      kind: FieldKind.money,
      optional: true,
      start: ({ settings }) => {
        const now = settings[USAGE_CAP];
        return now ? centsToInput(Number(now)) : '';
      },
    },
  ],
  build: (values) => {
    const typed = values[USAGE_CAP];
    return [setting(USAGE_CAP, typed ? String(cents(typed)) : '')];
  },
};

export const BUSINESS_TEMPLATES: readonly Template[] = [
  ...PLACE_TEMPLATES,
  contact,
  payments,
  insurance,
  formats,
  cancellation,
  businessText,
  cap,
];
