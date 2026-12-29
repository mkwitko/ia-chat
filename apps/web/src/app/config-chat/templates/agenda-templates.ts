import type { ChatOptions, VisitOption } from './templates-api';
import { settingField, settingsTemplate } from './setting-fields';
import { serviceChoices } from './service-fields';
import { listOf, slotOf } from './template-model';
import { FieldKind, type Field, type Template, type Values } from './template-types';

// H-291: Agenda.

const KNOWN = 'known';
const NEW = 'new';
const CAME = 'attended';
const MISSED = 'no_show';
const MAX_NAME = 120;
const MAX_MARKS = 30;
const NO_SERVICE = 'Cadastre um serviço primeiro, em "Serviços e preços".';
const NO_VISIT = 'Não há atendimento marcado daqui para a frente.';

const ahead = ({ visits }: ChatOptions) => visits.filter((one) => !one.started);
const past = ({ visits }: ChatOptions) => visits.filter((one) => one.started);
const titled = (list: readonly { id: string; title: string }[]) =>
  list.map(({ id, title }) => ({ value: id, label: title }));
const visitOf = (options: ChatOptions, { visit }: Values): VisitOption | undefined =>
  options.visits.find((one) => one.id === visit);
const noneAhead = (options: ChatOptions) => (ahead(options).length > 0 ? undefined : NO_VISIT);

const VISIT: Field = {
  id: 'visit',
  label: 'Qual atendimento?',
  kind: FieldKind.select,
  choices: (options) => titled(ahead(options)),
};
const DAY: Field = {
  id: 'day',
  label: 'Dia',
  kind: FieldKind.date,
  resets: true,
  start: ({ today }) => today,
};
const SLOT: Field = { id: 'slot', label: 'Horários livres', kind: FieldKind.slot };

const book: Template = {
  id: 'visit-book',
  label: 'Marcar um horário',
  empty: ({ services }) => (services.length > 0 ? undefined : NO_SERVICE),
  fields: [
    {
      id: 'who',
      label: 'Para quem?',
      kind: FieldKind.select,
      start: ({ clients }) => (clients.length > 0 ? KNOWN : NEW),
      choices: () => [
        { value: KNOWN, label: 'Quem já está na lista de clientes' },
        { value: NEW, label: 'Pessoa nova' },
      ],
    },
    { id: 'person', label: 'Cliente', kind: FieldKind.person, when: (_, { who }) => who === KNOWN },
    {
      id: 'name',
      label: 'Nome',
      kind: FieldKind.text,
      max: MAX_NAME,
      when: (_, { who }) => who === NEW,
    },
    {
      id: 'phone',
      label: 'WhatsApp com DDD',
      kind: FieldKind.phone,
      when: (_, { who }) => who === NEW,
    },
    { id: 'service', label: 'Serviço', kind: FieldKind.select, choices: serviceChoices },
    DAY,
    { ...SLOT, slots: (_, { day = '', service = '' }) => ({ day, serviceId: service }) },
  ],
  build: ({ who, person, name = '', phone, service, slot }) => [
    {
      kind: 'visit_book',
      key: crypto.randomUUID(),
      patient: who === KNOWN ? { contactId: person } : { name: name.trim(), phone },
      serviceId: service,
      ...slotOf(slot),
    },
  ],
};

const move: Template = {
  id: 'visit-move',
  label: 'Remarcar um atendimento',
  empty: noneAhead,
  fields: [
    VISIT,
    {
      ...DAY,
      label: 'Novo dia',
      when: (_, { visit }) => Boolean(visit),
      start: (options, values) => visitOf(options, values)?.day ?? '',
    },
    {
      ...SLOT,
      when: (_, { visit }) => Boolean(visit),
      slots: (options, values) => {
        const { serviceId = '', professionalId } = visitOf(options, values) ?? {};
        return { day: values.day ?? '', serviceId, professionalId, moving: values.visit };
      },
    },
  ],
  build: ({ visit, slot }) => [
    {
      kind: 'visit_move',
      key: crypto.randomUUID(),
      appointmentId: visit,
      startsAt: slotOf(slot)?.startsAt,
    },
  ],
};

const cancel: Template = {
  id: 'visit-cancel',
  label: 'Cancelar um atendimento',
  empty: noneAhead,
  fields: [VISIT],
  build: ({ visit }) => [{ kind: 'visit_cancel', appointmentId: visit }],
};

const mark: Template = {
  id: 'visit-mark',
  label: 'Dizer quem veio e quem faltou',
  empty: (options) =>
    past(options).length > 0
      ? undefined
      : 'Nenhum atendimento dos últimos 14 dias está sem marcação.',
  fields: [
    {
      id: 'outcome',
      label: 'O que aconteceu?',
      kind: FieldKind.select,
      start: () => CAME,
      choices: () => [
        { value: CAME, label: 'Compareceu' },
        { value: MISSED, label: 'Faltou' },
      ],
    },
    {
      id: 'visits',
      label: 'Quem?',
      kind: FieldKind.checks,
      max: MAX_MARKS,
      choices: (options) => titled(past(options).toReversed()),
    },
  ],
  build: ({ outcome, visits }) =>
    listOf(visits).map((appointmentId) => ({ kind: 'visit_mark', appointmentId, outcome })),
};

const leave: Template = {
  id: 'waitlist-leave',
  label: 'Tirar alguém da lista de espera',
  empty: ({ waitlist }) =>
    waitlist.length > 0 ? undefined : 'Ninguém está na lista de espera agora.',
  fields: [
    {
      id: 'entry',
      label: 'Quem?',
      kind: FieldKind.select,
      choices: ({ waitlist }) => titled(waitlist),
    },
  ],
  build: ({ entry }) => [{ kind: 'waitlist_leave', entryId: entry }],
};

const summaries = settingsTemplate({
  id: 'summary-times',
  label: 'Quando receber o resumo da agenda',
  fields: [
    settingField('dailySummary', 'Resumo do dia, de manhã', { kind: FieldKind.time }),
    settingField('nightlySummary', 'Agenda de amanhã, à noite', { kind: FieldKind.time }),
  ],
});
const step = settingsTemplate({
  id: 'slot-step',
  label: 'De quanto em quanto tempo oferecer horários',
  fields: [settingField('slotStep', 'Oferecer horários')],
});

export const AGENDA_TEMPLATES: readonly Template[] = [
  book,
  move,
  cancel,
  mark,
  leave,
  step,
  summaries,
];
