import type { ClientChange } from './change-client.ts';
import { clientFieldOf } from './client-fields.ts';
import { clientLabel } from './client-find.ts';
import type { Described } from './describe.ts';
import { formatReais } from './money.ts';
import type { ApiRequest } from './requests.ts';
import { put } from './setting-kinds.ts';
import type { ClientRef, ConfigState } from './state.ts';
import { dayText } from './words.ts';

// H-284, H-286: the card and the request of each change about a client.

type Of<K extends ClientChange['kind']> = Extract<ClientChange, { kind: K }>;
const GONE = 'não encontrado';
const REASON = 'correction';
const markText = (returning: boolean): string => (returning ? 'já é cliente' : 'sem a marca');

const packageOf = (client: ClientRef, id: string) => client.packages.find((one) => one.id === id);

const CARD: {
  readonly [K in ClientChange['kind']]: (change: Of<K>, client: ClientRef) => Described;
} = {
  client_mark: ({ returning }, client) => ({
    title: clientLabel(client),
    before: markText(client.returning),
    after: markText(returning),
  }),
  client_edit: ({ field, value }, client) => {
    const { title, before, after } = clientFieldOf(field);
    return {
      title: `${clientLabel(client)}: ${title}`,
      before: before(client),
      after: after(value, client),
    };
  },
  client_package: ({ name, sessions, priceCents, purchasedOn, paid }, client) => ({
    title: `${clientLabel(client)}: pacote`,
    before: 'não registrado',
    after: [
      name,
      `${String(sessions)} sessões`,
      formatReais(priceCents),
      `comprado em ${dayText(purchasedOn)}`,
      paid ? 'pago' : 'ainda não pago',
    ].join(' · '),
  }),
  client_session: ({ packageId, delta }, client) => {
    const { name = '', used = 0, sessions = 0 } = packageOf(client, packageId) ?? {};
    const usedText = (count: number) => `${String(count)} de ${String(sessions)} usadas`;
    return {
      title: `${clientLabel(client)}: ${name}`,
      before: usedText(used),
      after: usedText(used + delta),
    };
  },
};

const REQUEST: {
  readonly [K in ClientChange['kind']]: (change: Of<K>, client: ClientRef) => ApiRequest | null;
} = {
  client_mark: ({ contactId, returning }) =>
    put('/api/customers/returning', { contactId, returning }),
  client_edit: ({ field, value }, client) => clientFieldOf(field).request(value, client),
  client_package: ({ contactId, name, sessions, priceCents, purchasedOn, paid }) => ({
    method: 'POST',
    url: `/api/customers/${contactId}/packages`,
    payload: { name, sessions, priceCents, purchasedOn, paid },
  }),
  client_session: ({ contactId, packageId, delta }, client) =>
    packageOf(client, packageId)
      ? {
          method: 'POST',
          url: `/api/customers/${contactId}/packages/${packageId}/adjust`,
          payload: { delta, reason: REASON },
        }
      : null,
};

const clientOf = ({ contactId }: ClientChange, { clients }: ConfigState) =>
  clients.find((one) => one.id === contactId);

/** The entry of the change's own kind: the tables are typed kind by kind, the lookup cannot be. */
export function describeClient(change: ClientChange, state: ConfigState): Described {
  const client = clientOf(change, state);
  if (!client) return { title: 'Cliente', before: GONE, after: GONE };
  const card = CARD[change.kind] as (change: ClientChange, client: ClientRef) => Described;
  return card(change, client);
}

/** Null when the client is gone since the proposal. */
export function clientRequest(change: ClientChange, state: ConfigState): ApiRequest | null {
  const client = clientOf(change, state);
  if (!client) return null;
  const request = REQUEST[change.kind] as (
    change: ClientChange,
    client: ClientRef,
  ) => ApiRequest | null;
  return request(change, client);
}
