import type { ChatOptions, ProfessionalOption } from './templates-api';
import { listOf } from './template-model';
import { FieldKind, type Field, type Template, type Values } from './template-types';

// H-291: Horários e folgas.

const OPEN = 'open';
const CLOSED = 'closed';
const MAX_REASON = 120;
const WEEKDAYS = [
  { value: '1', label: 'Segunda' },
  { value: '2', label: 'Terça' },
  { value: '3', label: 'Quarta' },
  { value: '4', label: 'Quinta' },
  { value: '5', label: 'Sexta' },
  { value: '6', label: 'Sábado' },
  { value: '0', label: 'Domingo' },
];
const Problem = {
  order: 'O fim precisa ser depois do começo.',
  pause: 'A pausa precisa de começo e fim, dentro do horário.',
  halfDay: 'Diga o começo e o fim, ou deixe os dois vazios para o dia todo.',
} as const;

const whoOf = (options: ChatOptions, { who }: Values): ProfessionalOption | undefined =>
  options.professionals.find((one) => one.id === who) ?? options.professionals[0];
/** Only asked when there is more than one; alone, the server takes the first. */
const WHO: Field = {
  id: 'who',
  label: 'De quem é a agenda?',
  kind: FieldKind.select,
  when: ({ professionals }) => professionals.length > 1,
  start: ({ professionals }) => professionals[0]?.id ?? '',
  choices: ({ professionals }) => professionals.map(({ id, name }) => ({ value: id, label: name })),
};
const whose = ({ who }: Values) => (who ? { professionalId: who } : {});

/** The hours of the first day ticked: the start of the form for all of them. */
function windowsOf(options: ChatOptions, values: Values) {
  const [day] = listOf(values.days);
  return (whoOf(options, values)?.rules ?? [])
    .filter((one) => String(one.weekday) === day)
    .toSorted((one, other) => one.start.localeCompare(other.start));
}
const isOpen = (_: ChatOptions, { state = OPEN }: Values) => state === OPEN;

const HOURS: readonly Field[] = [
  {
    id: 'start',
    label: 'Começa às',
    kind: FieldKind.time,
    when: isOpen,
    start: (options, values) => windowsOf(options, values)[0]?.start ?? '',
  },
  {
    id: 'end',
    label: 'Termina às',
    kind: FieldKind.time,
    when: isOpen,
    start: (options, values) => windowsOf(options, values).at(-1)?.end ?? '',
  },
  {
    id: 'pauseStart',
    label: 'Pausa das (opcional)',
    kind: FieldKind.time,
    optional: true,
    when: isOpen,
    start: (options, values) => {
      const [first, ...others] = windowsOf(options, values);
      return others.length > 0 ? (first?.end ?? '') : '';
    },
  },
  {
    id: 'pauseEnd',
    label: 'Até as',
    kind: FieldKind.time,
    optional: true,
    when: isOpen,
    start: (options, values) => {
      const [, ...others] = windowsOf(options, values);
      return others.at(-1)?.start ?? '';
    },
  },
];

/** Times as HH:MM compare as text. */
function hoursProblem({ state = OPEN, start = '', end = '', ...rest }: Values): string | undefined {
  if (state !== OPEN || !start || !end) return undefined;
  if (end <= start) return Problem.order;
  const { pauseStart = '', pauseEnd = '' } = rest;
  if (!pauseStart && !pauseEnd) return undefined;
  const inside = start < pauseStart && pauseStart < pauseEnd && pauseEnd < end;
  return inside ? undefined : Problem.pause;
}

function windowsFrom({ start, end, pauseStart, pauseEnd }: Values) {
  return pauseStart && pauseEnd
    ? [
        { start, end: pauseStart },
        { start: pauseEnd, end },
      ]
    : [{ start, end }];
}

const weekHours: Template = {
  id: 'week-hours',
  label: 'Mudar meu horário na semana',
  fields: [
    WHO,
    {
      id: 'days',
      label: 'Quais dias?',
      hint: 'Pode marcar vários com o mesmo horário.',
      kind: FieldKind.checks,
      choices: () => WEEKDAYS,
    },
    {
      id: 'state',
      label: 'Nesses dias',
      kind: FieldKind.select,
      start: () => OPEN,
      choices: () => [
        { value: OPEN, label: 'Atendo' },
        { value: CLOSED, label: 'Não atendo' },
      ],
    },
    ...HOURS,
  ],
  problem: hoursProblem,
  build: (values, options) => {
    const windows = values.state === CLOSED ? [] : windowsFrom(values);
    const onRequest = whoOf(options, values)?.onRequest ?? [];
    return listOf(values.days)
      .map(Number)
      .flatMap((weekday) => [
        { kind: 'availability', weekday, windows, ...whose(values) },
        // Fixed hours, or none: the day is no longer arranged case by case.
        ...(onRequest.includes(weekday)
          ? [{ kind: 'on_request', weekday, date: null, enabled: false, ...whose(values) }]
          : []),
      ]);
  },
};

const timeOff: Template = {
  id: 'time-off',
  label: 'Marcar folga ou férias',
  fields: [
    WHO,
    { id: 'from', label: 'Do dia', kind: FieldKind.date },
    { id: 'to', label: 'Até o dia', kind: FieldKind.date, start: (_, { from = '' }) => from },
    { id: 'fromTime', label: 'Das (vazio = dia todo)', kind: FieldKind.time, optional: true },
    { id: 'toTime', label: 'Até as', kind: FieldKind.time, optional: true },
    {
      id: 'reason',
      label: 'Motivo, só para você (opcional)',
      kind: FieldKind.text,
      max: MAX_REASON,
      optional: true,
    },
  ],
  problem: ({ from = '', to = '', fromTime = '', toTime = '' }) => {
    if (from && to && to < from) return Problem.order;
    if (Boolean(fromTime) !== Boolean(toTime)) return Problem.halfDay;
    return from === to && fromTime && toTime <= fromTime ? Problem.order : undefined;
  },
  build: (values) => {
    const { from, to, fromTime, toTime, reason = '' } = values;
    return [
      {
        kind: 'time_off',
        fromDay: from,
        toDay: to,
        ...(fromTime && toTime ? { fromTime, toTime } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
        ...whose(values),
      },
    ];
  },
};

const timeOffRemove: Template = {
  id: 'time-off-remove',
  label: 'Desmarcar uma folga',
  empty: ({ timeOffs }) => (timeOffs.length > 0 ? undefined : 'Você não tem folga marcada.'),
  fields: [
    {
      id: 'off',
      label: 'Qual folga?',
      kind: FieldKind.select,
      choices: ({ timeOffs }) => timeOffs.map(({ id, text }) => ({ value: id, label: text })),
    },
  ],
  build: ({ off }) => [{ kind: 'remove', what: 'time_off', target: off }],
};

const dateHours: Template = {
  id: 'date-hours',
  label: 'Horário diferente numa data',
  fields: [WHO, { id: 'date', label: 'Que dia?', kind: FieldKind.date }, ...HOURS],
  problem: hoursProblem,
  build: (values) => [
    { kind: 'date_hours', date: values.date, windows: windowsFrom(values), ...whose(values) },
  ],
};

export const HOURS_TEMPLATES: readonly Template[] = [weekHours, timeOff, dateHours, timeOffRemove];
