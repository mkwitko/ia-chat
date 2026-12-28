import { Feature } from '../features.ts';
import { packagesOf } from './profile-setting.ts';
import { ChangeKind, MAX_CLIENTS } from './change.ts';
import { isClientChange, type ClientChange, type ClientKind } from './change-client.ts';
import { alreadySo, clientFieldOf } from './client-fields.ts';
import { clientLabel, findClient } from './client-find.ts';
import { FEATURE_LABEL } from './feature-labels.ts';
import type { Ctx, Raw } from './model.ts';
import { digitsBacked, numberInText, priceInText } from './numbers.ts';
import type { ClientRef, ConfigState } from './state.ts';

// H-284, H-286: what the owner asked about clients, one change per client. What cannot be
// prepared is said by name, and the rest still goes to the card.

export interface ClientChanges {
  changes: ClientChange[];
  /** What the owner must know about what was left out. */
  notes: string[];
}
type Built = { change: ClientChange } | { note: string };
type Build = (raw: Raw, client: ClientRef, ctx: Ctx) => Built;

const SAME = 'já está assim, não precisa mudar.';
const ASK_VALUE = 'Pode me dizer de novo o que mudar, com o valor exato?';

/** Why the plan or the switch keeps this from working, or null when it is on. */
function featureOff(feature: Feature | undefined, { features }: ConfigState): string | null {
  const found = features.find((one) => one.feature === feature);
  if (!feature || found?.enabled) return null;
  const label = FEATURE_LABEL[feature];
  return found?.included
    ? `"${label}" está desligado. Se quiser usar, me peça: "ligue ${label}".`
    : `"${label}" não faz parte do seu plano.`;
}

const mark: Build = ({ enabled }, client) => {
  if (enabled === null) return { note: ASK_VALUE };
  if (client.returning === enabled) return { note: `${clientLabel(client)} ${SAME}` };
  return { change: { kind: ChangeKind.clientMark, contactId: client.id, returning: enabled } };
};

const edit: Build = ({ clientField: field, value: raw }, client, { text, state }) => {
  if (!field || raw === null) return { note: `${clientLabel(client)}: ${ASK_VALUE}` };
  const def = clientFieldOf(field);
  const off = featureOff(def.feature, state);
  if (off) return { note: off };
  const value = def.fit(raw.trim(), { text, client });
  if (value === null) return { note: `${clientLabel(client)}, ${def.title}: ${ASK_VALUE}` };
  if (alreadySo(field, value, client)) return { note: `${clientLabel(client)} ${SAME}` };
  return { change: { kind: ChangeKind.clientEdit, contactId: client.id, field, value } };
};

/** The registered package of that name fills what the owner did not say; a new one says it all. */
const buy: Build = (raw, client, { text, state }) => {
  const off = featureOff(Feature.packageBalance, state);
  if (off) return { note: off };
  const wanted = raw.serviceName?.trim() ?? '';
  const offered = packagesOf(state).find(({ name }) => name.toLowerCase() === wanted.toLowerCase());
  const sessions = raw.sessions ?? offered?.sessions;
  const priceCents = raw.priceCents ?? offered?.priceCents;
  const named = wanted.length > 0 && (offered !== undefined || digitsBacked(wanted, text));
  const backed =
    (raw.sessions === null ||
      raw.sessions === offered?.sessions ||
      numberInText(raw.sessions, text)) &&
    (raw.priceCents === null ||
      raw.priceCents === offered?.priceCents ||
      priceInText(raw.priceCents, text));
  if (!named || !sessions || priceCents === undefined || !backed)
    return {
      note: `Que pacote é o de ${clientLabel(client)}? Me diga o nome, quantas sessões e o valor.`,
    };
  const day = raw.fromDay && raw.fromDay <= state.today ? raw.fromDay : state.today;
  return {
    change: {
      kind: ChangeKind.clientPackage,
      contactId: client.id,
      name: offered?.name ?? wanted,
      sessions,
      priceCents,
      purchasedOn: day,
      paid: raw.enabled === true,
    },
  };
};

/** Used from the oldest package with one left, like "Compareceu"; given back to the newest. */
const session: Build = ({ enabled }, client, { state }) => {
  const off = featureOff(Feature.packageBalance, state);
  if (off) return { note: off };
  const using = enabled !== false;
  const found = using
    ? client.packages.find(({ used, sessions }) => used < sessions)
    : client.packages.findLast(({ used }) => used > 0);
  const why = using ? 'não tem pacote com sessão sobrando' : 'não tem sessão usada para devolver';
  if (!found) return { note: `${clientLabel(client)} ${why}.` };
  const delta = using ? 1 : -1;
  const ids = { contactId: client.id, packageId: found.id };
  return { change: { kind: ChangeKind.clientSession, ...ids, delta } };
};

const BUILD: Readonly<Record<ClientKind, Build>> = {
  client_mark: mark,
  client_edit: edit,
  client_package: buy,
  client_session: session,
};

const missingNote = (names: readonly string[]): string =>
  `Não achei na sua lista de clientes: ${names.join(', ')}. Confira o nome ou o número em Clientes.`;

type Outcome = Built | { missing: string };

function resolve(raw: Raw & { kind: ClientKind }, name: string, ctx: Ctx): Outcome {
  const found = findClient(name, ctx);
  if ('missing' in found) return found;
  if ('doubt' in found) return { note: found.doubt };
  return BUILD[raw.kind](raw, found.client, ctx);
}

const namesOf = ({ clients }: Raw): string[] =>
  (clients ?? []).map((name) => name.trim()).filter(Boolean);

export function clientChanges(raws: readonly Raw[], ctx: Ctx): ClientChanges {
  const outcomes = raws
    .filter(isClientChange)
    .flatMap((raw) => namesOf(raw).map((name) => resolve(raw, name, ctx)));
  // By content: the same change or note asked twice goes once.
  const built = outcomes.flatMap((one) => ('change' in one ? [one.change] : []));
  const changes = [...new Map(built.map((one) => [JSON.stringify(one), one])).values()];
  const missing = new Set(outcomes.flatMap((one) => ('missing' in one ? [one.missing] : [])));
  const notes = new Set(outcomes.flatMap((one) => ('note' in one ? [one.note] : [])));
  if (missing.size > 0) notes.add(missingNote([...missing]));
  if (changes.length > MAX_CLIENTS)
    notes.add(`Preparei os primeiros ${String(MAX_CLIENTS)}. Aplique e me mande os outros.`);
  return { changes: changes.slice(0, MAX_CLIENTS), notes: [...notes] };
}
