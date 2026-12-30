import { ChangeKind, ProfileField, type Change } from './change.ts';
import { describeAccount } from './describe-account.ts';
import { place, tone } from './describe-extra.ts';
import { formatReais } from './money.ts';
import { onOffText, spanText } from './setting-kinds.ts';
import { rulesOf, type ConfigState } from './state.ts';
import { dayText, WEEKDAYS, whoseText, windowsText } from './words.ts';

// The before/after list the owner reads before tapping "Aplicar". Words for the owner (pt-BR).

export interface Described {
  title: string;
  before: string;
  after: string;
}

const NONE = 'nenhuma';
const NONE_REGISTERED = 'não cadastrado';
const UNKNOWN = 'não encontrado';

function availability(change: Extract<Change, { kind: 'availability' }>, state: ConfigState) {
  const day = WEEKDAYS[change.weekday] ?? '';
  const current = rulesOf(state, change.professionalId).filter(
    (rule) => rule.weekday === change.weekday,
  );
  return {
    title: `Horário de ${day}${whoseText(state, change.professionalId)}`,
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

function timeOff(change: Extract<Change, { kind: 'time_off' }>, state: ConfigState) {
  const days =
    change.fromDay === change.toDay
      ? dayText(change.fromDay)
      : `${dayText(change.fromDay)} a ${dayText(change.toDay)}`;
  const hours =
    change.fromTime && change.toTime ? `, das ${change.fromTime} às ${change.toTime}` : '';
  return {
    title: `Folga${whoseText(state, change.professionalId)}`,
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
    before: spanText(state.profile.cancelNoticeMinutes),
    after: spanText(Number(change.value)),
  };
}

export function describeChange(change: Change, state: ConfigState): Described {
  switch (change.kind) {
    case ChangeKind.availability:
      return availability(change, state);
    case ChangeKind.service:
      return service(change, state);
    case ChangeKind.timeOff:
      return timeOff(change, state);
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
        before: onOffText(state.nearVisits),
        after: onOffText(change.enabled),
      };
    case ChangeKind.tone:
      return tone(change, state);
    default:
      return describeAccount(change, state);
  }
}
