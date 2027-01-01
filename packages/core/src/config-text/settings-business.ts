import * as z from 'zod';
import {
  LateMove,
  OUTSIDE_DEFAULT,
  OutsideAnswer,
  parseBusinessProfile,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  PROFILE_LIMITS,
  SERVICE_FORMAT_LABEL,
  ServiceFormat,
  type BusinessProfile,
} from '../profile/business-profile.ts';
import {
  choice,
  choices,
  name,
  onOff,
  put,
  said,
  Switch,
  type SettingDef,
} from './setting-kinds.ts';
import { profileRequest, profileText } from './profile-setting.ts';
import type { ConfigState } from './state.ts';

// H-277: the business settings of the chat's catalog (settings.ts).

const MAX_PROFESSIONAL_NAME = 80;
const PROTOCOL = /^https?:\/\/(?:www\.)?/i;
const NON_DIGITS = /\D/g;
const { text: long, short, url, welcome } = PROFILE_LIMITS;

/** H-292: moving a visit has its own notice, or follows the cancellation's. */
const SAME_NOTICE = 'same';
const RESCHEDULE_NOTICE = {
  [SAME_NOTICE]: 'o mesmo prazo de desmarcar',
  '0': 'sem prazo',
  '120': 'até 2 horas antes',
  '240': 'até 4 horas antes',
  '720': 'até 12 horas antes',
  '1440': 'até 24 horas antes',
  '2880': 'até 48 horas antes',
} as const;

/** H-301: a move asked for after that deadline. */
const LATE_MOVE = {
  [LateMove.no]: 'não, o pedido vem para mim',
  [LateMove.sameDay]: 'sim, só para outro horário no mesmo dia',
  [LateMove.anyDay]: 'sim, para qualquer dia',
} as const satisfies Record<LateMove, string>;
const lateMoves = z.enum(LateMove);

/** H-312: requests that are not about the clinic. */
const OUTSIDE_ANSWER = {
  [OutsideAnswer.pass]: 'diz que você responde e passa a conversa para você',
  [OutsideAnswer.decline]: 'agradece e recusa com educação',
} as const satisfies Record<OutsideAnswer, string>;
const outsideAnswers = z.enum(OutsideAnswer);
const outside = (key: keyof typeof OUTSIDE_DEFAULT, title: string): SettingDef =>
  choice(OUTSIDE_ANSWER, {
    title,
    current: (state) => profileOf(state)[key] ?? OUTSIDE_DEFAULT[key],
    request: (value, state) => profileRequest(state, { [key]: outsideAnswers.parse(value) }),
  });

const profileOf = (state: ConfigState): BusinessProfile =>
  parseBusinessProfile(state.profile.businessProfile);
/** The address itself must be the owner's; "https://" may be added. */
const linkSaid = (value: string, text: string): boolean =>
  URL.canParse(value) && PROTOCOL.test(value) && said(value.replace(PROTOCOL, ''), text);
const phoneSaid = (value: string, text: string): boolean => {
  const digits = value.replace(NON_DIGITS, '');
  return digits.length > 0 && text.replace(NON_DIGITS, '').includes(digits);
};
const chosen = <T extends string>(options: Readonly<Record<string, T>>, value: string): T[] =>
  Object.values(options).filter((option) =>
    value
      .split(',')
      .map((item) => item.trim())
      .includes(option),
  );

function flag(key: 'privateOnly' | 'reimbursementReceipt', title: string): SettingDef {
  return onOff({
    title,
    current: (state) => (profileOf(state)[key] ? Switch.on : Switch.off),
    request: (value, state) => profileRequest(state, { [key]: value === Switch.on }),
  });
}

export const BUSINESS_SETTINGS = {
  professionalName: name(MAX_PROFESSIONAL_NAME, {
    title: 'Seu nome, como o assistente fala',
    current: (state) => state.tone.professionalName,
    request: (value, { tone }) => put('/api/tone', { ...tone, professionalName: value }),
  }),
  description: profileText('description', { title: 'Sobre o consultório', max: long }),
  phone: profileText('phone', { title: 'Telefone', max: short, accepts: phoneSaid }),
  website: profileText('website', { title: 'Site', max: url, accepts: linkSaid }),
  social: profileText('social', { title: 'Instagram', max: url, accepts: said }),
  otherSocial: profileText('otherSocial', { title: 'Outras redes', max: url, accepts: said }),
  reviewLink: profileText('reviewLink', {
    title: 'Link de avaliação no Google',
    max: url,
    accepts: linkSaid,
  }),
  paymentMethods: choices(PAYMENT_METHOD_LABEL, {
    title: 'Formas de pagamento',
    current: (state) => profileOf(state).paymentMethods.join(','),
    request: (value, state) =>
      profileRequest(state, { paymentMethods: chosen(PaymentMethod, value) }),
  }),
  cancellationPolicy: profileText('cancellationPolicy', {
    title: 'Regra de cancelamento e falta',
    max: long,
  }),
  rescheduleNotice: choice(RESCHEDULE_NOTICE, {
    title: 'Até quando a pessoa pode remarcar',
    current: (state) => String(profileOf(state).rescheduleNoticeMinutes ?? SAME_NOTICE),
    request: (value, state) =>
      profileRequest(state, {
        rescheduleNoticeMinutes: value === SAME_NOTICE ? undefined : Number(value),
      }),
  }),
  lateMove: choice(LATE_MOVE, {
    title: 'Remarcar em cima da hora, depois do prazo',
    current: (state) => profileOf(state).lateMove ?? LateMove.no,
    request: (value, state) => profileRequest(state, { lateMove: lateMoves.parse(value) }),
  }),
  personalMatters: outside('personalMatters', 'Pedido pessoal (favor, dinheiro, convite)'),
  salesOffers: outside('salesOffers', 'Vendedor ou outra empresa'),
  outsideText: profileText('outsideText', {
    title: 'O que dizer em assunto fora do atendimento',
    max: PROFILE_LIMITS.outside,
  }),
  serviceFormats: choices(SERVICE_FORMAT_LABEL, {
    title: 'Onde você atende',
    current: (state) => profileOf(state).serviceFormats.join(','),
    request: (value, state) =>
      profileRequest(state, { serviceFormats: chosen(ServiceFormat, value) }),
  }),
  homeArea: profileText('homeArea', { title: 'Região do atendimento em casa', max: short }),
  insurances: profileText('insurances', { title: 'Convênios', max: long }),
  privateOnly: flag('privateOnly', 'Só particular'),
  reimbursementReceipt: flag('reimbursementReceipt', 'Recibo para reembolso'),
  audience: profileText('audience', { title: 'Quem você atende', max: long }),
  preparation: profileText('preparation', { title: 'O que levar ou vestir', max: long }),
  welcomeMessage: profileText('welcomeMessage', { title: 'Mensagem de boas-vindas', max: welcome }),
} as const satisfies Record<string, SettingDef>;
