import { LEAD_FOLLOW_UP_MAX_DAYS, LEAD_FOLLOW_UP_MIN_DAYS } from '../growth/lead-follow-up.ts';
import { RETURN_MAX_DAYS, RETURN_MIN_DAYS } from '../growth/return-alert.ts';
import { REVIEW_MAX_DELAY_HOURS, REVIEW_MIN_DELAY_HOURS } from '../growth/review-request.ts';
import { PreregField } from '../preregistration.ts';
import {
  MAX_REMINDER_OFFSET_MINUTES,
  MAX_REMINDERS,
  MIN_REMINDER_OFFSET_MINUTES,
} from '../reminders/offsets.ts';
import {
  choice,
  choices,
  clockText,
  count,
  minuteOfDay,
  name,
  onOff,
  put,
  spans,
  Switch,
  timeOfDay,
  type SettingDef,
} from './setting-kinds.ts';
import { BUSINESS_SETTINGS } from './settings-business.ts';
import { MORE_SETTINGS } from './settings-more.ts';
import type { ConfigState } from './state.ts';

// H-277: every single-value setting the chat may change, one line of data each. The same table
// feeds the prompt, the check, the card and the request, so a new setting is one entry here.

const MAX_ASSISTANT_NAME = 40;
const MIN_RESUME = 15;
const MAX_RESUME = 10_080;
const DAYS = 'dias';

type Assistant = ConfigState['assistant'];
const assistantPut = (state: ConfigState, changed: Partial<Assistant>) =>
  put('/api/assistant/settings', { ...state.assistant, ...changed });
const listOf = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const ASSISTANT_SETTINGS = {
  autonomy: choice(
    {
      auto: 'responde sozinho',
      approve: 'escreve e espera você aprovar',
      off: 'desligado, não responde ninguém',
    },
    {
      title: 'Quanto o assistente faz sozinho',
      current: (state) => state.assistant.autonomy,
      request: (value, state) => assistantPut(state, { autonomy: value }),
    },
  ),
  identityMode: choice(
    {
      assistant: 'como assistente virtual',
      clinic: 'como a recepção',
      professional: 'como você, em primeira pessoa',
    },
    {
      title: 'Como ele se apresenta',
      current: (state) => state.assistant.identityMode,
      request: (value, state) => assistantPut(state, { identityMode: value }),
    },
  ),
  assistantName: name(MAX_ASSISTANT_NAME, {
    title: 'Nome do assistente',
    current: (state) => state.assistant.assistantName,
    request: (value, state) => assistantPut(state, { assistantName: value }),
  }),
  resumeAfter: spans(
    { min: MIN_RESUME, max: MAX_RESUME, most: 1, none: 'só quando você devolver a conversa' },
    {
      title: 'Quando ele volta a responder depois que você assume',
      current: ({ assistant }) => String(assistant.resumeAfterMinutes ?? ''),
      request: (value, state) =>
        assistantPut(state, { resumeAfterMinutes: value ? Number(value) : null }),
    },
  ),
  preregistration: choices(
    {
      [PreregField.fullName]: 'nome completo',
      [PreregField.birthDate]: 'data de nascimento',
      [PreregField.heardFrom]: 'como conheceu o consultório',
    },
    {
      title: 'O que perguntar a quem é novo',
      current: (state) => state.preregistration.join(','),
      request: (value) => put('/api/assistant/preregistration', { fields: listOf(value) }),
    },
  ),
} as const satisfies Record<string, SettingDef>;

const AGENDA_SETTINGS = {
  slotStep: choice(
    {
      '0': 'conforme a duração do serviço',
      '15': 'a cada 15 min',
      '20': 'a cada 20 min',
      '30': 'a cada 30 min',
      '60': 'a cada 1 hora',
    },
    {
      title: 'De quanto em quanto tempo oferecer horários',
      current: (state) => String(state.agenda.slotStep),
      request: (value) => put('/api/agenda/slot-step', { minutes: Number(value) }),
    },
  ),
  nightlySummary: timeOfDay({
    title: 'Hora do resumo da agenda de amanhã',
    current: (state) => clockText(state.agenda.nightlySummaryMinute),
    request: (value) => put('/api/agenda/summary-time', { minute: minuteOfDay(value) }),
  }),
  dailySummary: timeOfDay({
    title: 'Hora do resumo da manhã',
    current: (state) => clockText(state.agenda.dailySummaryMinute),
    request: (value) => put('/api/agenda/daily-summary-time', { minute: minuteOfDay(value) }),
  }),
} as const satisfies Record<string, SettingDef>;

const MESSAGE_SETTINGS = {
  reminders: spans(
    {
      min: MIN_REMINDER_OFFSET_MINUTES,
      max: MAX_REMINDER_OFFSET_MINUTES,
      most: MAX_REMINDERS,
      none: 'sem lembretes',
    },
    {
      title: 'Lembretes antes do horário',
      current: (state) => state.messages.reminderOffsets.join(','),
      request: (value) =>
        put('/api/notifications/reminders', { offsetsMinutes: listOf(value).map(Number) }),
    },
  ),
  returnAfterDays: count(
    { min: RETURN_MIN_DAYS, max: RETURN_MAX_DAYS, unit: DAYS },
    {
      title: 'Dias até chamar a pessoa para voltar',
      current: (state) => String(state.messages.returnAfterDays),
      request: (value) => put('/api/growth/return-alert', { days: Number(value) }),
    },
  ),
  reviewDelayHours: count(
    { min: REVIEW_MIN_DELAY_HOURS, max: REVIEW_MAX_DELAY_HOURS, unit: 'horas' },
    {
      title: 'Horas depois da consulta para pedir avaliação',
      current: (state) => String(state.messages.reviewDelayHours),
      request: (value) => put('/api/growth/review-request', { delayHours: Number(value) }),
    },
  ),
  leadFollowUpDays: count(
    { min: LEAD_FOLLOW_UP_MIN_DAYS, max: LEAD_FOLLOW_UP_MAX_DAYS, unit: DAYS },
    {
      title: 'Dias para retomar quem não marcou',
      // Saving is approving the text (H-44): the owner reads it before "Aplicar".
      note: ({ messages: { leadFollowUp } }) =>
        leadFollowUp.text ? '' : ` e aprova a mensagem "${leadFollowUp.defaultText}"`,
      current: (state) => String(state.messages.leadFollowUp.days),
      request: (value, { messages }) =>
        put('/api/growth/lead-follow-up', {
          days: Number(value),
          text: messages.leadFollowUp.text ?? messages.leadFollowUp.defaultText,
        }),
    },
  ),
  weeklyReport: onOff({
    title: 'Resumo da semana para você',
    current: (state) => (state.messages.weeklyReport ? Switch.on : Switch.off),
    request: (value) => put('/api/notifications/weekly-report', { enabled: value === Switch.on }),
  }),
} as const satisfies Record<string, SettingDef>;

export const SETTINGS = {
  ...BUSINESS_SETTINGS,
  ...ASSISTANT_SETTINGS,
  ...AGENDA_SETTINGS,
  ...MESSAGE_SETTINGS,
  ...MORE_SETTINGS,
} as const satisfies Record<string, SettingDef>;
export type SettingKey = keyof typeof SETTINGS;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];
export const settingOf = (key: SettingKey): SettingDef => SETTINGS[key];
