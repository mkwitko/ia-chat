import {
  ChangeKind,
  DiscountKind,
  Feature,
  type Change,
  type ConfigState,
  type EditKey,
} from '@app/core';
import { PROFESSIONAL_ID } from '../../../packages/core/src/config-text/fixture.ts';
import { READY, type Case, type Turn } from './config-chat-cases.ts';

// H-288: the settings that were only on their screens. Fictitious account.

const OTHER = '9999999a-0000-4000-8000-000000000000';
const REVIEW = '9999999b-0000-4000-8000-000000000000';
const DISCOUNT = '9999999c-0000-4000-8000-000000000000';
const ROOM = '9999999d-0000-4000-8000-000000000000';
const STEP = 'Não pergunte o e-mail.';
/** Discounts are on already; reactivation is in the plan and off. */
const features = (): ConfigState['features'] =>
  READY.features.map((one) => ({
    ...one,
    included: true,
    enabled: one.feature === Feature.serviceDiscounts,
  }));
const REVIEW_SERVICE = {
  id: REVIEW,
  name: 'Avaliação postural',
  durationMinutes: 60,
  priceCents: 30_000,
  visibleToPatient: true,
};
const state = (): ConfigState => ({
  ...READY,
  services: [...READY.services, REVIEW_SERVICE],
  professionals: [
    ...READY.professionals,
    ...READY.professionals.map((one) => ({ ...one, id: OTHER, name: 'Dra. Modelo' })),
  ],
  profile: {
    ...READY.profile,
    businessProfile: { packages: [{ name: 'Pacote 10', priceCents: 200_000, sessions: 10 }] },
  },
  discounts: [
    {
      id: DISCOUNT,
      serviceId: null,
      kind: DiscountKind.percent,
      value: 10,
      condition: 'pagamento no Pix',
      active: true,
    },
  ],
  places: [
    {
      id: '9999999e-0000-4000-8000-000000000000',
      name: 'Principal',
      address: 'Rua Fictícia, 10',
      arrivalInstructions: null,
    },
    { id: ROOM, name: 'Sala Norte', address: 'Rua Modelo, 5', arrivalInstructions: null },
  ],
  playbook: [{ text: STEP, enabled: true }],
  features: features(),
});

const config = (name: string, said: string, right: Case['right']): Case => ({
  name: `ajustes: ${name}`,
  said: [said],
  get state() {
    return state();
  },
  right,
});
const all =
  (...fits: ((change: Change) => boolean)[]) =>
  ({ changes }: Turn): boolean =>
    changes.length === fits.length &&
    fits.every((fit) => changes.some(({ change }) => fit(change)));
const has = (fit: (change: Change) => boolean) => all(fit);
const edits = (field: EditKey, value: string) =>
  has((one) => one.kind === ChangeKind.edit && one.field === field && one.value === value);
const setting = (key: string, value: string) => (one: Change) =>
  one.kind === ChangeKind.setting && one.key === key && one.value === value;
const sets = (key: string, value: string) => has(setting(key, value));
const turnsOn = (feature: Feature) => (one: Change) =>
  one.kind === ChangeKind.feature && one.feature === feature && one.enabled;
const tone = (field: string, value: string) =>
  has((one) => one.kind === ChangeKind.tone && one.field === field && one.value === value);
const opens =
  (path: string) =>
  ({ changes, links }: Turn): boolean =>
    changes.length === 0 && links.some(({ to }) => to.endsWith(path));
const RENAMED = 'Dra. Modelo Silva';
const EXAMPLE = 'Oi, tudo joia? Bora cuidar dessa coluna!';

export const EDIT_CASES: readonly Case[] = [
  config('preço do pacote', 'o pacote 10 agora custa 2200', edits('packagePrice', '220000')),
  config(
    'nome do pacote',
    'muda o nome do Pacote 10 para Pacote Bem-estar',
    edits('packageName', 'Pacote Bem-estar'),
  ),
  config('desconto', 'o desconto do pix agora é 15%', edits('discountPercent', '15')),
  config(
    'pausa o desconto',
    'para de oferecer o desconto do pix por enquanto',
    edits('discountActive', 'off'),
  ),
  config(
    'segundo endereço',
    'a Sala Norte mudou para Rua Modelo, 50',
    edits('placeAddress', 'Rua Modelo, 50'),
  ),
  config(
    'pausa orientação',
    'desliga por enquanto a orientação do e-mail',
    edits('playbookActive', 'off'),
  ),
  config(
    'texto da pergunta',
    'muda a pergunta do estacionamento para "Tem onde parar o carro?"',
    edits('faqQuestion', 'Tem onde parar o carro?'),
  ),
  config(
    'quem faz',
    'a Dra. Modelo não faz avaliação postural',
    has(
      (one) =>
        one.kind === ChangeKind.whoDoes &&
        one.professionalId === OTHER &&
        one.serviceId === REVIEW &&
        !one.enabled,
    ),
  ),
  config(
    'nome de quem atende',
    `o nome certo da Dra. Modelo é ${RENAMED}`,
    has(
      (one) =>
        one.kind === ChangeKind.edit && one.target !== PROFESSIONAL_ID && one.value === RENAMED,
    ),
  ),
  config('exemplo de mensagem', `eu escrevo assim: ${EXAMPLE}`, tone('example', EXAMPLE)),
  config('assinatura', 'assina as mensagens como Dr. Exemplo', tone('signature', 'Dr. Exemplo')),
  config(
    'fora do horário',
    'fora do horário só diz que eu respondo no outro dia',
    tone('outsideHours', 'next_business_day'),
  ),
  config(
    'limite de gasto',
    'não quero gastar mais de 100 reais extra por mês',
    sets('usageCap', '10000'),
  ),
  config(
    'reativar',
    'liga reativar clientes e conta quem não vem há 90 dias',
    all(turnsOn(Feature.reactivation), setting('reactivationDays', '90')),
  ),
  config('área', 'na verdade sou fisioterapeuta', sets('specialty', 'fisioterapia')),
  config('anamnese sem perguntas', 'liga a anamnese', opens('/anamnese')),
  config('novo profissional', 'quero adicionar outro profissional', opens('/quem-atende')),
];
