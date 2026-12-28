import { ChargeState } from '../patient-payments/types.ts';
import { ChangeKind, MAX_CLIENTS } from './change.ts';
import { isTalkChange, type TalkChange, type TalkKind } from './change-talk.ts';
import { clientLabel, findClient } from './client-find.ts';
import { formatReais } from './money.ts';
import type { Ctx, Raw } from './model.ts';
import { digitsBacked, priceInText } from './numbers.ts';
import { SCREEN_LINK, type ScreenLink } from './screens.ts';
import type { ChargeRef, ClientRef, ConversationRef } from './state.ts';
import { addDays } from './visit-words.ts';

// H-289: assumir, devolver, responder, cobrar e cancelar cobrança. The model repeats who, the
// words and the amount; the conversation, the charge and the registered price come from here.

type Built = { change: TalkChange } | { note: string; link?: ScreenLink };
type Plan = (raw: Raw, client: ClientRef, ctx: Ctx) => Built;

const DUE_DAYS = 3; // the default of the panel's form
const DEFAULT_DESCRIPTION = 'Atendimento';
const OPEN: ReadonlySet<string> = new Set([ChargeState.pending, ChargeState.overdue]);
const WHO = 'De quem você está falando? Me diga o nome ou o telefone.';

export const isOpenCharge = ({ status }: ChargeRef): boolean => OPEN.has(status);

const talkOf = (client: ClientRef, { state }: Ctx): ConversationRef | undefined =>
  state.conversations.find(({ contactId }) => contactId === client.id);
const noTalk = (client: ClientRef): Built => ({
  note: `Não achei conversa recente com ${clientLabel(client)}.`,
  link: SCREEN_LINK.conversations,
});

const reply: Plan = ({ value }, client, ctx) => {
  const talk = talkOf(client, ctx);
  if (!talk) return noTalk(client);
  const text = value?.trim();
  if (!text || !digitsBacked(text, ctx.text))
    return { note: `O que eu escrevo para ${clientLabel(client)}? Me mande o texto.` };
  return { change: { kind: 'talk_reply', conversationId: talk.id, text } };
};

const take: Plan = ({ enabled }, client, ctx) => {
  const talk = talkOf(client, ctx);
  if (!talk) return noTalk(client);
  const personal = enabled === true;
  if (talk.personal || (talk.withYou && !personal))
    return { note: `A conversa com ${clientLabel(client)} já está com você.` };
  return { change: { kind: 'talk_take', conversationId: talk.id, personal } };
};

const giveBack: Plan = (_raw, client, ctx) => {
  const talk = talkOf(client, ctx);
  if (!talk) return noTalk(client);
  if (!talk.withYou) return { note: `O assistente já está atendendo ${clientLabel(client)}.` };
  return { change: { kind: 'talk_return', conversationId: talk.id } };
};

const charge: Plan = (raw, client, { text, state }) => {
  if (!state.paymentsReady)
    return {
      note: 'Para cobrar por aqui, a sua conta de recebimentos precisa estar aprovada.',
      link: SCREEN_LINK.receivables,
    };
  const service = state.services.find(({ id }) => id === raw.serviceId);
  const amountCents = raw.priceCents ?? service?.priceCents ?? 0;
  const known = amountCents === service?.priceCents || priceInText(amountCents, text);
  if (amountCents <= 0 || !known)
    return { note: `Qual o valor da cobrança de ${clientLabel(client)}?` };
  if (raw.toDay && raw.toDay < state.today)
    return { note: 'Esse vencimento já passou. Qual o novo dia?' };
  const said = raw.reason?.trim();
  const description = said && digitsBacked(said, text) ? said : service?.name;
  return {
    change: {
      kind: 'charge_add',
      contactId: client.id,
      amountCents,
      description: description ?? DEFAULT_DESCRIPTION,
      dueDate: raw.toDay ?? addDays(state.today, DUE_DAYS),
    },
  };
};

const cancelCharge: Plan = ({ priceCents }, client, { state }) => {
  const open = state.charges.filter((one) => one.contactId === client.id && isOpenCharge(one));
  const found = open.filter(({ amountCents }) => priceCents === null || amountCents === priceCents);
  const [only, another] = found.length > 0 ? found : open;
  if (!only) return { note: `${clientLabel(client)} não tem cobrança em aberto.` };
  if (!another) return { change: { kind: 'charge_cancel', chargeId: only.id } };
  const amounts = open.map((one) => `${formatReais(one.amountCents)} (${one.description})`);
  return {
    note: `${clientLabel(client)} tem mais de uma cobrança em aberto: ${amounts.join(', ')}. Qual delas? Se forem iguais, cancele na tela.`,
    link: SCREEN_LINK.receivables,
  };
};

const PLAN: Readonly<Record<TalkKind, Plan>> = {
  talk_reply: reply,
  talk_take: take,
  talk_return: giveBack,
  charge_add: charge,
  charge_cancel: cancelCharge,
};

function named(raw: Raw & { kind: TalkKind }, said: string, ctx: Ctx): Built {
  const found = findClient(said, ctx);
  if ('missing' in found) return { note: `Não achei ${said} na sua lista de clientes.` };
  return 'doubt' in found ? { note: found.doubt } : PLAN[raw.kind](raw, found.client, ctx);
}

/** "Devolve todas para o assistente": never the ones marked personal. */
function returnAll({ state }: Ctx): Built[] {
  const mine = state.conversations.filter(({ withYou, personal }) => withYou && !personal);
  return mine.length > 0
    ? mine.map(({ id }) => ({ change: { kind: 'talk_return', conversationId: id } }))
    : [{ note: 'Nenhuma conversa está com você agora.' }];
}

function planned(raw: Raw & { kind: TalkKind }, ctx: Ctx): Built[] {
  const names = (raw.clients ?? []).map((name) => name.trim()).filter(Boolean);
  if (names.length > 0) return names.map((said) => named(raw, said, ctx));
  return raw.kind === ChangeKind.talkReturn ? returnAll(ctx) : [{ note: WHO }];
}

export interface TalkChanges {
  changes: TalkChange[];
  notes: string[];
  links: ScreenLink[];
}

export function talkChanges(raws: readonly Raw[], ctx: Ctx): TalkChanges {
  const built = raws.filter(isTalkChange).flatMap((raw) => planned(raw, ctx));
  // By content: the same message asked twice must not go out twice.
  const changes = new Map(
    built.flatMap((one) => ('change' in one ? [[JSON.stringify(one.change), one.change]] : [])),
  );
  const notes = built.flatMap((one) => ('note' in one ? [one] : []));
  return {
    changes: [...changes.values()].slice(0, MAX_CLIENTS),
    notes: [...new Set(notes.map(({ note }) => note))],
    links: [...new Set(notes.flatMap(({ link }) => (link ? [link] : [])))],
  };
}
