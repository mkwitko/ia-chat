import { ChargeState } from '../patient-payments/types.ts';
import { clientLabel, findClient } from './client-find.ts';
import type { Ctx } from './model.ts';
import type { ScreenLink } from './screens.ts';
import { SCREEN_LINK } from './screens.ts';
import type { ClientRef, ConfigState } from './state.ts';
import { chargeText, talkLink } from './talk-cards.ts';
import { isOpenCharge } from './talk-changes.ts';
import type { ChatList } from './visit-look.ts';
import { localMoment, momentText } from './visit-words.ts';

// H-289: "quem está esperando?", "quem me deve?", "quantas sessões a Ana tem?". Written by the
// code from the account and shown apart from the reply: no name goes back to the model.

export interface Seen {
  lists: ChatList[];
  notes: string[];
  links: ScreenLink[];
}
const MOST_LINES = 15;

const cut = (lines: string[], none: string): string[] => {
  if (lines.length === 0) return [none];
  const more = lines.length - MOST_LINES;
  return more > 0 ? [...lines.slice(0, MOST_LINES), `e mais ${String(more)}`] : lines;
};
const nameIn = ({ clients }: ConfigState, contactId: string): string => {
  const client = clients.find(({ id }) => id === contactId);
  return client ? clientLabel(client) : 'Sem nome';
};

function waitingList(state: ConfigState): Seen {
  const lines = state.conversations
    .filter(({ waiting }) => waiting)
    .map(({ contactId, urgent, since }) => {
      const when = since ? `, desde ${momentText(localMoment(since, state.timezone))}` : '';
      return `${nameIn(state, contactId)}${urgent ? ' · URGENTE' : ''}${when}`;
    });
  const list = { title: 'Esperando você responder', lines: cut(lines, 'Ninguém esperando.') };
  return { lists: [list], notes: [], links: [SCREEN_LINK.conversations] };
}

function chargeLists(state: ConfigState, client: ClientRef | undefined): Seen {
  const about = state.charges.filter(({ contactId }) => !client || contactId === client.id);
  const line = (one: (typeof about)[number]) =>
    `${nameIn(state, one.contactId)} · ${chargeText(one)}${one.status === ChargeState.overdue ? ' · ATRASADA' : ''}`;
  const open = about.filter(isOpenCharge).map(line);
  const paid = about.filter(({ status }) => status === ChargeState.paid).map(line);
  const lists = [
    { title: 'Em aberto', lines: cut(open, 'Nenhuma cobrança em aberto.') },
    { title: 'Pagas', lines: cut(paid, 'Nenhuma cobrança paga ainda.') },
  ];
  return { lists, notes: [], links: [SCREEN_LINK.receivables] };
}

function balanceList(state: ConfigState, client: ClientRef | undefined): Seen {
  const holders = (client ? [client] : state.clients).flatMap((one) =>
    one.packages
      .filter(({ used, sessions }) => client !== undefined || used < sessions)
      .map(({ name, used, sessions }) => {
        const left = `restam ${String(sessions - used)} de ${String(sessions)}`;
        return `${clientLabel(one)} · ${name}: ${left}`;
      }),
  );
  const lines = cut(holders, 'Nenhum pacote com sessões.');
  return { lists: [{ title: 'Sessões de pacote', lines }], notes: [], links: [] };
}

function openTalk(state: ConfigState, client: ClientRef | undefined): Seen {
  const talk = state.conversations.find(({ contactId }) => contactId === client?.id);
  const none = { lists: [], links: [SCREEN_LINK.conversations] };
  if (!client) return { ...none, notes: [] };
  return talk
    ? { lists: [], notes: [], links: [talkLink(talk.id, state)] }
    : { ...none, notes: [`Não achei conversa recente com ${clientLabel(client)}.`] };
}

const SHOW = {
  waiting: waitingList,
  talk: openTalk,
  charges: chargeLists,
  packages: balanceList,
} as const;
export type TalkLook = keyof typeof SHOW;
export const isTalkLook = (at: string): at is TalkLook => at in SHOW;

export function talkLook(at: TalkLook, who: string | null, ctx: Ctx): Seen {
  if (!who?.trim()) return SHOW[at](ctx.state, undefined);
  const found = findClient(who, ctx);
  if ('client' in found) return SHOW[at](ctx.state, found.client);
  const note = 'doubt' in found ? found.doubt : `Não achei ${who} na sua lista de clientes.`;
  return { lists: [], notes: [note], links: [] };
}
