import { ChangeKind, ProfileField, type Change } from './change.ts';
import { place, tone } from './describe-extra.ts';
import { formatReais } from './money.ts';
import type { ConfigState } from './state.ts';
import type { Window } from './windows.ts';

// The before/after list the owner reads before tapping "Aplicar". Words for the owner (pt-BR).

export interface Described {
  title: string;
  before: string;
  after: string;
}

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] as const;
const CLOSED = 'fechado';
const NONE = 'nenhuma';
const NONE_REGISTERED = 'não cadastrado';
const onOff = (on: boolean): string => (on ? 'ligado' : 'desligado');
const UNKNOWN = 'não encontrado';

const MINUTES_PER_HOUR = 60;
/** "24 horas", or minutes when it is not whole hours. */
function durationText(minutes: number): string {
  const hours = minutes / MINUTES_PER_HOUR;
  if (!Number.isInteger(hours) || hours === 0) return `${String(minutes)} min`;
  return hours === 1 ? '1 hora' : `${String(hours)} horas`;
}

const windowsText = (windows: readonly Window[]): string =>
  windows.length === 0 ? CLOSED : windows.map((one) => `${one.start} às ${one.end}`).join(' e ');
const dayText = (iso: string): string => iso.split('-').toReversed().join('/');

function availability(change: Extract<Change, { kind: 'availability' }>, state: ConfigState) {
  const day = WEEKDAYS[change.weekday] ?? '';
  const current = state.rules.filter((rule) => rule.weekday === change.weekday);
  return {
    title: `Horário de ${day}`,
    before: windowsText(current),
    after: windowsText(change.windows),
  };
}

function service(change: Extract<Change, { kind: 'service' }>, state: ConfigState) {
  const found = state.services.find((one) => one.id === change.serviceId);
  const title = found ? `Serviço ${found.name}` : 'Serviço';
  const before: string[] = [];
  const after: string[] = [];
  if (change.priceCents !== undefined) {
    before.push(found ? formatReais(found.priceCents) : UNKNOWN);
    after.push(formatReais(change.priceCents));
  }
  if (change.durationMinutes !== undefined) {
    before.push(found ? `${String(found.durationMinutes)} min` : UNKNOWN);
    after.push(`${String(change.durationMinutes)} min`);
  }
  return { title, before: before.join(' · '), after: after.join(' · ') };
}

function timeOff(change: Extract<Change, { kind: 'time_off' }>) {
  const days =
    change.fromDay === change.toDay
      ? dayText(change.fromDay)
      : `${dayText(change.fromDay)} a ${dayText(change.toDay)}`;
  const hours =
    change.fromTime && change.toTime ? `, das ${change.fromTime} às ${change.toTime}` : '';
  return {
    title: 'Folga',
    before: 'Atende normalmente',
    after: `Sem atendimento em ${days}${hours}`,
  };
}

function faqAdd(change: Extract<Change, { kind: 'faq_add' }>) {
  return { title: `Nova pergunta: ${change.question}`, before: NONE, after: change.answer };
}

function faqEdit(change: Extract<Change, { kind: 'faq_edit' }>, state: ConfigState) {
  const found = state.knowledge.find((item) => item.id === change.knowledgeId);
  return {
    title: `Resposta: ${found?.question ?? UNKNOWN}`,
    before: found?.answer ?? NONE,
    after: change.answer,
  };
}

function profile(change: Extract<Change, { kind: 'profile' }>, state: ConfigState) {
  if (change.field === ProfileField.name)
    return { title: 'Nome do consultório', before: state.profile.name, after: change.value };
  return {
    title: 'Aviso mínimo para cancelar',
    before: durationText(state.profile.cancelNoticeMinutes),
    after: durationText(Number(change.value)),
  };
}

export function describeChange(change: Change, state: ConfigState): Described {
  switch (change.kind) {
    case ChangeKind.availability:
      return availability(change, state);
    case ChangeKind.service:
      return service(change, state);
    case ChangeKind.timeOff:
      return timeOff(change);
    case ChangeKind.faqAdd:
      return faqAdd(change);
    case ChangeKind.faqEdit:
      return faqEdit(change, state);
    case ChangeKind.profile:
      return profile(change, state);
    case ChangeKind.serviceAdd:
      return {
        title: `Novo serviço: ${change.name}`,
        before: NONE_REGISTERED,
        after: `${formatReais(change.priceCents)} · ${String(change.durationMinutes)} min`,
      };
    case ChangeKind.place:
      return place(change, state);
    case ChangeKind.nearVisits:
      return {
        title: 'Juntar com os horários já marcados',
        before: onOff(state.nearVisits),
        after: onOff(change.enabled),
      };
    case ChangeKind.tone:
      return tone(change, state);
    default: {
      const unreachable: never = change;
      return unreachable;
    }
  }
}
