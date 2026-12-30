import { CHAT_TOPICS } from '../chat-topics';
import { isReady, shownFields, valuesOf, withValue } from './template-model';
import type { Values } from './template-types';
import type { ChatOptions, ClientOption } from './templates-api';

// Fictitious account of the templates' tests (H-291).

const BLANK: ClientOption = {
  ...{ id: '', name: null, phone: null, returning: false, email: null, origin: 'site' },
  ...{ callName: null, preferredPeriod: 'morning', preferredWeekdays: [0, 2], tags: [] },
  ...{ lostReason: null, optedOut: false, packages: [] },
};

export const OPTIONS: ChatOptions = {
  today: '2027-01-04',
  services: [
    { id: 's1', name: 'Consulta', durationMinutes: 60, priceCents: 18_000, visibleToPatient: true },
    {
      id: 's2',
      name: 'Avaliação',
      durationMinutes: 30,
      priceCents: 9_050,
      visibleToPatient: false,
    },
  ],
  packages: [{ name: 'Pacote 10', priceCents: 150_000, sessions: 10 }],
  discounts: [{ id: 'd1', title: '10% em tudo', active: true }],
  professionals: [
    {
      id: 'p1',
      name: 'Dr. Exemplo',
      rules: [
        { weekday: 1, start: '14:00', end: '18:00' },
        { weekday: 1, start: '08:00', end: '12:00' },
      ],
      onRequest: [6],
    },
  ],
  timeOffs: [],
  switches: [
    { kind: 'setting', key: 'confirmationOn', title: 'Confirmação', on: true },
    { kind: 'feature', key: 'review_request', title: 'Pedir avaliação', on: false },
  ],
  texts: [{ key: 'noShow', title: 'Falta', text: 'Oi {nome}', placeholders: ['nome'] }],
  settings: {
    ...{ reminders: '1440', returnAfterDays: '30', reviewDelayHours: '3', resumeAfter: '' },
    ...{ paymentMethods: 'pix,cash', phone: '', website: '', usageCap: '15050', slotStep: '0' },
  },
  tone: { formality: 'formal', length: 'short', emoji: 'never', greeting: 'Oi!', signature: '' },
  choices: {},
  timezone: 'America/Sao_Paulo',
  business: { name: 'Consultório Exemplo', cancelNoticeMinutes: 120 },
  places: [{ id: 'l1', name: 'Centro', address: 'Rua Exemplo, 10', arrival: '' }],
  playbook: [
    { text: 'Pergunte o nome, sempre', enabled: true },
    { text: 'Não peça o e-mail', enabled: false },
  ],
  playbookFull: false,
  neverWords: ['querido'],
  faqs: [{ id: 'f1', question: 'Tem estacionamento?', answer: 'Sim' }],
  unanswered: [{ id: 'q1', ids: ['q1', 'q2'], question: 'Atende criança?' }],
  packageBalance: true,
  crm: true,
  paymentsReady: true,
  visits: [
    {
      ...{ id: 'v1', title: 'Ana · sexta', day: '2027-01-08', started: false },
      ...{ serviceId: 's1', professionalId: 'p1' },
    },
    {
      ...{ id: 'v2', title: 'Bia · ontem', day: '2027-01-03', started: true },
      ...{ serviceId: 's1', professionalId: 'p1' },
    },
  ],
  waitlist: [],
  talks: [
    { id: 't1', title: 'Ana', withYou: true, personal: false, waiting: true },
    { id: 't2', title: 'Bia', withYou: false, personal: false, waiting: false },
    { id: 't3', title: 'Tia', withYou: true, personal: true, waiting: false },
  ],
  charges: [{ id: 'c1', title: 'Ana · R$ 150,00' }],
  clients: [
    { ...BLANK, id: 'ana', name: 'Ana Exemplo', phone: '+5511900008888', tags: ['a, b'] },
    {
      ...{ ...BLANK, id: 'bia', name: 'Bia', phone: null, returning: true },
      packages: [{ id: 'k1', name: 'Pacote 10', sessions: 10, used: 10 }],
    },
  ],
};
export const templates = CHAT_TOPICS.flatMap((topic) => topic.templates ?? []);
export const templateOf = (id: string) => {
  const found = templates.find((one) => one.id === id);
  if (!found) throw new Error(`no template ${id}`);
  return found;
};
/** Fills the form one field at a time, as the owner does. */
export function fill(id: string, answers: Values) {
  const template = templateOf(id);
  let typed: Values = {};
  for (const field of template.fields) {
    const value = answers[field.id];
    if (value !== undefined) typed = withValue(template, typed, [field, value]);
  }
  const values = valuesOf(template, typed, OPTIONS);
  const shown = shownFields(template, values, OPTIONS).map((field) => field.id);
  return {
    ...{ values, shown, ready: isReady(template, values, OPTIONS) },
    problem: template.problem?.(values, OPTIONS),
    changes: template.build(values, OPTIONS),
  };
}
