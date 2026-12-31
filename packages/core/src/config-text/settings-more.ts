import { REACTIVATION_MAX_DAYS, REACTIVATION_MIN_DAYS } from '../growth/reactivation.ts';
import { activeQuestions } from '../anamnesis/questions.ts';
import { Feature } from '../features.ts';
import { SPECIALTY_OPTIONS } from '../onboarding/templates.ts';
import { formatReais } from './money.ts';
import { priceInText } from './numbers.ts';
import { NOTICE_GROUP_LABEL } from '../notices.ts';
import { choice, choices, count, onOff, put, Switch, type SettingDef } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-288: the settings that were only on their screens: the area, the anamnesis form, who counts
// as gone and the limit of extra spending.

const AREAS = Object.fromEntries(SPECIALTY_OPTIONS.map((one) => [one.specialty, one.label]));
const NO_CAP = 'sem limite';
const CENTS = /^\d+$/;

const anamnesisPut = ({ anamnesis }: ConfigState, changed: object) =>
  put('/api/assistant/anamnesis', { ...anamnesis, ...changed });
const switchPut = (changed: object) => put('/api/notifications/message-switches', changed);
/** The owner reads the questions on the screen before any client gets them. */
const hasQuestions = ({ anamnesis }: ConfigState): boolean =>
  activeQuestions(anamnesis.questions ?? []).length > 0;

export const MORE_SETTINGS = {
  specialty: choice(AREAS, {
    title: 'Sua área de atuação',
    note: () => '. Seus serviços e textos continuam como estão',
    current: ({ specialty }) => specialty ?? '',
    request: (specialty) => ({
      method: 'POST',
      url: '/api/onboarding/specialty',
      payload: { specialty },
    }),
  }),
  anamnesis: {
    ...onOff({
      title: 'Formulário de anamnese',
      current: ({ anamnesis }) => (anamnesis.enabled ? Switch.on : Switch.off),
      request: (value, state) => anamnesisPut(state, { enabled: value === Switch.on }),
    }),
    ready: hasQuestions,
  },
  anamnesisWhen: {
    ...choice(
      {
        after_first_booking: 'depois do primeiro agendamento',
        link_only: 'só quando você manda o link',
      },
      {
        title: 'Quando a anamnese é enviada',
        current: ({ anamnesis }) => anamnesis.trigger,
        request: (trigger, state) => anamnesisPut(state, { trigger }),
      },
    ),
    ready: hasQuestions,
  },
  confirmationOn: onOff({
    title: 'Mensagem automática de confirmação do agendamento',
    current: ({ messages }) => (messages.confirmationOn ? Switch.on : Switch.off),
    request: (value) => switchPut({ confirmation: value === Switch.on }),
  }),
  remindersOn: onOff({
    title: 'Lembretes automáticos antes do horário (todos)',
    current: ({ messages }) => (messages.remindersOn ? Switch.on : Switch.off),
    request: (value) => switchPut({ reminders: value === Switch.on }),
  }),
  myNotices: choices(NOTICE_GROUP_LABEL, {
    title: 'Avisos no seu celular',
    note: () =>
      '. Urgência, cliente na porta, conversa passada a você e resposta para aprovar avisam sempre',
    current: ({ messages }) => messages.noticesOn.join(','),
    request: (value) =>
      switchPut({
        notices: value
          .split(',')
          .map((one) => one.trim())
          .filter(Boolean),
      }),
  }),
  reactivationDays: {
    ...count(
      { min: REACTIVATION_MIN_DAYS, max: REACTIVATION_MAX_DAYS, unit: 'dias' },
      {
        title: 'Dias sem vir para entrar na lista de reativar clientes',
        current: ({ reactivationDays }) => String(reactivationDays ?? ''),
        request: (value) => put('/api/reactivation/settings', { inactiveDays: Number(value) }),
      },
    ),
    ready: ({ features }) =>
      features.some(({ feature, included }) => feature === Feature.reactivation && included),
  },
  usageCap: {
    title: 'Limite de gasto extra por mês',
    format: 'em centavos; vazio = sem limite',
    accepts: (value, text) => !value || (CENTS.test(value) && priceInText(Number(value), text)),
    current: ({ usageCapCents }) => String(usageCapCents ?? ''),
    show: (value) => (value ? formatReais(Number(value)) : NO_CAP),
    noteFor: (value) =>
      value ? '. Ao chegar nele, o assistente para de responder até o mês virar' : '',
    request: (value) => put('/api/usage/cap', { capCents: value ? Number(value) : null }),
  },
} as const satisfies Record<string, SettingDef>;
