import { Removable, ServiceDetail } from './change-account.ts';
import type { Change } from './change.ts';
import { isVisitChange, type VisitKind } from './change-visit.ts';
import { isTalkChange, type TalkKind } from './change-talk.ts';
import { describeTalk } from './talk-cards.ts';
import { describeVisit } from './visit-cards.ts';
import { describeClient } from './client-cards.ts';
import { isClientChange, type ClientKind } from './change-client.ts';
import type { Described } from './describe.ts';
import { FEATURE_LABEL } from './feature-labels.ts';
import { editDef } from './edits.ts';
import { describeWhoDoes } from './who-does.ts';
import { messageCleared, messageNote, messageNow, messageTitle } from './message-texts.ts';
import { formatReais } from './money.ts';
import { discountText, entryOf } from './removable.ts';
import { onOffText, Switch } from './setting-kinds.ts';
import { settingOf } from './settings.ts';
import { agendaOf, type ConfigState } from './state.ts';
import { dayText, WEEKDAYS, whoseText, windowsText } from './words.ts';

// H-277: before and after of the changes that make the chat complete, for the owner (pt-BR).

type Of<K extends Change['kind']> = Extract<Change, { kind: K }>;
const EMPTY = 'vazio';
const NEW = 'não cadastrado';
const GONE = 'removido';
const WEEKLY = 'horário da semana';
const ON_REQUEST = 'sob consulta: você combina caso a caso';
const FOLLOWS = 'segue o horário da semana';

const DETAIL_TITLE: Readonly<Record<ServiceDetail, string>> = {
  [ServiceDetail.whatToBring]: 'o que levar',
  [ServiceDetail.preparation]: 'preparo antes',
  [ServiceDetail.attire]: 'roupa',
  [ServiceDetail.cancellationPolicy]: 'regra de cancelamento',
  [ServiceDetail.name]: 'nome',
  [ServiceDetail.visibleToPatient]: 'aparece para o cliente',
};
const REMOVE_TITLE: Readonly<Record<Removable, string>> = {
  [Removable.service]: 'Remover serviço',
  [Removable.faq]: 'Remover pergunta',
  [Removable.timeOff]: 'Remover folga',
  [Removable.discount]: 'Remover desconto',
  [Removable.place]: 'Remover endereço',
  [Removable.package]: 'Remover pacote',
  [Removable.playbookStep]: 'Remover orientação ao assistente',
  [Removable.neverWord]: 'Liberar palavra proibida',
  [Removable.toneExample]: 'Remover exemplo de como você escreve',
  [Removable.toneExpression]: 'Remover expressão',
  [Removable.dateHours]: 'Remover horário especial',
  [Removable.unanswered]: 'Dispensar pergunta sem resposta',
};

const othersKept = (count: number): string =>
  count === 0 ? 'nenhuma orientação' : `${String(count)} no roteiro, que continuam`;

function setting({ key, value }: Of<'setting'>, state: ConfigState): Described {
  const def = settingOf(key);
  const after = `${def.show(value)}${def.note?.(state) ?? ''}${def.noteFor?.(value) ?? ''}`;
  return { title: def.title, before: def.show(def.current(state)), after };
}

function edit({ field, target, value }: Of<'edit'>, state: ConfigState): Described {
  const { title, label, now, show } = editDef(field);
  const which = label(target, state);
  return {
    title: which ? `${title}: ${which}` : title,
    before: show(now(target, state)),
    after: show(value),
  };
}

function serviceDetail({ serviceId, field, value }: Of<'service_detail'>, state: ConfigState) {
  const service = state.services.find((one) => one.id === serviceId);
  const title = `${service?.name ?? 'Serviço'}: ${DETAIL_TITLE[field]}`;
  if (field === ServiceDetail.visibleToPatient) {
    const before = onOffText(service?.visibleToPatient ?? true);
    return { title, before, after: onOffText(value === Switch.on) };
  }
  return { title, before: service?.[field] ?? EMPTY, after: value || EMPTY };
}

function dateHours({ date, windows, professionalId }: Of<'date_hours'>, state: ConfigState) {
  const exceptions = agendaOf(state, professionalId)?.exceptions;
  const now = exceptions?.overrides.find((one) => one.date === date)?.windows;
  return {
    title: `Horário só de ${dayText(date)}${whoseText(state, professionalId)}`,
    before: now ? windowsText(now) : WEEKLY,
    after: windowsText(windows),
  };
}

function onRequest(change: Of<'on_request'>, state: ConfigState): Described {
  const { weekday, date, enabled, professionalId } = change;
  const exceptions = agendaOf(state, professionalId)?.exceptions;
  const day = date === null ? (WEEKDAYS[weekday ?? 0] ?? '') : dayText(date);
  const now =
    date === null ? exceptions?.weekdays.includes(weekday ?? 0) : exceptions?.dates.includes(date);
  return {
    title: `Atendimento de ${day}${whoseText(state, professionalId)}`,
    before: now ? ON_REQUEST : FOLLOWS,
    after: enabled ? ON_REQUEST : FOLLOWS,
  };
}

function packageAdd({ name, priceCents, sessions }: Of<'package_add'>): Described {
  const after = [formatReais(priceCents), sessions ? `${String(sessions)} sessões` : ''];
  return { title: `Novo pacote: ${name}`, before: NEW, after: after.filter(Boolean).join(' · ') };
}

const ACCOUNT_DESCRIBE: {
  readonly [K in AccountKind]: (change: Of<K>, state: ConfigState) => Described;
} = {
  setting,
  feature: ({ feature, enabled }, state) => ({
    title: FEATURE_LABEL[feature],
    before: onOffText(state.features.find((one) => one.feature === feature)?.enabled ?? false),
    after: onOffText(enabled),
  }),
  message: ({ key, text }, state) => ({
    title: messageTitle(key),
    before: messageNow(key, state),
    after: `${text || messageCleared(key, state)}${messageNote(key)}`,
  }),
  // The others stay: "nenhuma" read as if the roteiro were empty.
  playbook_add: ({ text }, { playbook }) => ({
    title: 'Nova orientação no roteiro do assistente',
    before: othersKept(playbook.length),
    after: text,
  }),
  service_detail: serviceDetail,
  discount_add: ({ serviceId, discount, value, condition }, state) => ({
    title: 'Novo desconto',
    before: NEW,
    after: discountText({ serviceId, kind: discount, value, condition }, state),
  }),
  package_add: packageAdd,
  place_add: ({ name, address }) => ({
    title: `Novo endereço: ${name}`,
    before: NEW,
    after: address,
  }),
  date_hours: dateHours,
  on_request: onRequest,
  edit,
  who_does: describeWhoDoes,
  remove: ({ what, target }, state) => ({
    title: REMOVE_TITLE[what],
    before: entryOf(what, target, state)?.text ?? target,
    after: GONE,
  }),
};
export type AccountKind =
  | 'setting'
  | 'feature'
  | 'message'
  | 'playbook_add'
  | 'service_detail'
  | 'discount_add'
  | 'package_add'
  | 'place_add'
  | 'date_hours'
  | 'on_request'
  | 'edit'
  | 'who_does'
  | 'remove';
export type AccountChange = Extract<
  Change,
  { kind: AccountKind | ClientKind | VisitKind | TalkKind }
>;

/** The entry of the change's own kind: the table is typed kind by kind, the lookup cannot be. */
export function describeAccount(change: AccountChange, state: ConfigState): Described {
  if (isTalkChange(change)) return describeTalk(change, state);
  if (isVisitChange(change)) return describeVisit(change, state);
  if (isClientChange(change)) return describeClient(change, state);
  const describe = ACCOUNT_DESCRIBE[change.kind] as (
    change: AccountChange,
    state: ConfigState,
  ) => Described;
  return describe(change, state);
}
