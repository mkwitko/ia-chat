import { ChangeKind } from './change.ts';
import type { TalkChange } from './change-talk.ts';
import { clientLabel } from './client-find.ts';
import type { Described } from './describe.ts';
import { formatReais } from './money.ts';
import type { ApiRequest } from './requests.ts';
import { SCREEN_LINK, type ScreenLink } from './screens.ts';
import type { ChargeRef, ConfigState } from './state.ts';
import { dayName } from './visit-words.ts';

// H-289: the card, the request and the screen of the changes in conversations and charges.

type Of<K extends TalkChange['kind']> = Extract<TalkChange, { kind: K }>;
const GONE = 'não encontrado';
const WITH_YOU = 'com você';
const WITH_ASSISTANT = 'com o assistente';

const nameOf = ({ clients }: Pick<ConfigState, 'clients'>, contactId: string | undefined) => {
  const client = clients.find(({ id }) => id === contactId);
  return client ? clientLabel(client) : GONE;
};
const talkIn = ({ conversations }: Pick<ConfigState, 'conversations'>, id: string) =>
  conversations.find((one) => one.id === id);

export const chargeText = ({
  amountCents,
  description,
  dueDate,
}: Pick<ChargeRef, 'amountCents' | 'description' | 'dueDate'>): string =>
  `${formatReais(amountCents)} · ${description} · vence ${dayName(dueDate)}`;

const CARD: {
  readonly [K in TalkChange['kind']]: (change: Of<K>, state: ConfigState) => Described;
} = {
  talk_reply: ({ conversationId, text }, state) => {
    const talk = talkIn(state, conversationId);
    return {
      title: `Mandar no WhatsApp para ${nameOf(state, talk?.contactId)}`,
      before: talk?.withYou
        ? 'a conversa está com você'
        : 'a conversa está com o assistente; ao mandar, ela passa para você',
      after: text,
    };
  },
  talk_take: ({ conversationId, personal }, state) => {
    const talk = talkIn(state, conversationId);
    return {
      title: `Conversa com ${nameOf(state, talk?.contactId)}`,
      before: talk?.withYou ? WITH_YOU : WITH_ASSISTANT,
      after: personal ? 'contato pessoal: o assistente não responde' : WITH_YOU,
    };
  },
  talk_return: ({ conversationId }, state) => ({
    title: `Conversa com ${nameOf(state, talkIn(state, conversationId)?.contactId)}`,
    before: WITH_YOU,
    after: WITH_ASSISTANT,
  }),
  charge_add: (change, state) => ({
    title: `Cobrar ${nameOf(state, change.contactId)}`,
    before: 'sem esta cobrança',
    after: chargeText(change),
  }),
  charge_cancel: ({ chargeId }, { charges, clients }) => {
    const found = charges.find(({ id }) => id === chargeId);
    return {
      title: `Cobrança de ${nameOf({ clients }, found?.contactId)}`,
      before: found ? chargeText(found) : GONE,
      after: 'cancelada',
    };
  },
};

export function describeTalk(change: TalkChange, state: ConfigState): Described {
  // The table is typed kind by kind; the lookup cannot be.
  const card = CARD[change.kind] as (change: TalkChange, state: ConfigState) => Described;
  return card(change, state);
}

const CHARGES = '/api/payments/charges';
const post = (url: string, payload: object): ApiRequest => ({ method: 'POST', url, payload });
const control = (id: string, payload: object) => post(`/api/conversations/${id}/control`, payload);

export function talkRequest(change: TalkChange): ApiRequest {
  switch (change.kind) {
    case ChangeKind.talkReply:
      return post(`/api/conversations/${change.conversationId}/messages`, { text: change.text });
    case ChangeKind.talkTake:
      return control(change.conversationId, { to: 'human', personal: change.personal });
    case ChangeKind.talkReturn:
      return control(change.conversationId, { to: 'ai' });
    case ChangeKind.chargeAdd: {
      const { contactId, amountCents, description, dueDate, patientDocument } = change;
      return post(CHARGES, { contactId, amountCents, description, dueDate, patientDocument });
    }
    case ChangeKind.chargeCancel:
      return { method: 'DELETE', url: `${CHARGES}/${change.chargeId}` };
  }
}

type LinkState = Pick<ConfigState, 'clients' | 'conversations'>;
export function talkLink(conversationId: string, state: LinkState): ScreenLink {
  const contactId = talkIn(state, conversationId)?.contactId;
  const to = `${SCREEN_LINK.conversations.to}/${conversationId}`;
  return { label: `Conversa com ${nameOf(state, contactId)}`, to };
}
