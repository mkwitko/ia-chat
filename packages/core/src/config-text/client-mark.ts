import { words } from '../agenda/name-match.ts';
import { ChangeKind, MAX_CLIENTS, type Change } from './change.ts';
import type { Ctx, Raw } from './model.ts';
import type { ClientRef } from './state.ts';

// H-284: "Ana, João e Pedro já são meus clientes". The model only repeats the names or
// phone numbers the owner wrote; who they are is found here, so the client list never goes to the model. A name nobody
// has, or more than one person has, becomes a question instead of a guess.

type ClientMark = Extract<Change, { kind: 'client_mark' }>;
export interface ClientMarks {
  changes: ClientMark[];
  /** What the owner must know about the names left out. */
  notes: string[];
}

const NON_DIGITS = /\D/g;
const LEADING_ZEROS = /^0+/;
/** Brazil's country code, only when a whole national number follows it. */
const COUNTRY = /^55(?=\d{10,11}$)/;
/** The ninth digit of a mobile, with or without the area code: old numbers still lack it. */
const NINTH = /^(\d{2})?9(?=\d{8}$)/;
const ENDING = 4;
const MOST_SHOWN = 5;
const NAMELESS = 'Sem nome';

const digitsOf = (text: string): string => text.replace(NON_DIGITS, '');
const national = (text: string): string =>
  digitsOf(text).replace(LEADING_ZEROS, '').replace(COUNTRY, '').replace(NINTH, '$1');

/** The whole number, without the area code, or just how it ends. */
function hasNumber(phone: string | null, said: string): boolean {
  const wanted = digitsOf(said);
  if (!wanted) return true;
  if (!phone || wanted.length < ENDING) return false;
  return national(phone).endsWith(national(said));
}

export const clientLabel = ({ name, phone }: ClientRef): string =>
  phone ? `${name ?? NAMELESS} (final ${phone.slice(-ENDING)})` : (name ?? NAMELESS);

/** Everyone with all the words and the number said; exactly that name wins over longer ones. */
function named(said: string, clients: readonly ClientRef[]): ClientRef[] {
  const wanted = words(said);
  if (wanted.length === 0 && !digitsOf(said)) return [];
  const found = clients.filter(({ name, phone }) => {
    const own = new Set(words(name ?? ''));
    return wanted.every((word) => own.has(word)) && hasNumber(phone, said);
  });
  const exact = found.filter(({ name }) => words(name ?? '').join(' ') === wanted.join(' '));
  return wanted.length > 0 && exact.length > 0 ? exact : found;
}

/** The name or number came from the owner's words, accents and case aside. */
function saidByOwner(name: string, text: string): boolean {
  const written = new Set(words(text));
  return words(name).every((word) => written.has(word)) && digitsOf(text).includes(digitsOf(name));
}

const doubt = (said: string, found: readonly ClientRef[]): string => {
  const shown = found.slice(0, MOST_SHOWN).map(clientLabel).join(', ');
  const more = found.length > MOST_SHOWN ? ' e outras' : '';
  return `Tem mais de uma pessoa com ${said}: ${shown}${more}. Qual delas? Pode dizer o sobrenome ou o final do telefone.`;
};

export function markClients(raws: readonly Raw[], { text, state }: Ctx): ClientMarks {
  const picked = new Map<string, ClientMark>();
  const missing = new Set<string>();
  const notes: string[] = [];
  const asked = raws.flatMap(({ kind, clients, enabled }) =>
    kind === ChangeKind.clientMark && enabled !== null
      ? (clients ?? []).map((said) => ({ said: said.trim(), returning: enabled }))
      : [],
  );
  for (const { said, returning } of asked.filter((one) => one.said)) {
    const found = saidByOwner(said, text) ? named(said, state.clients) : [];
    const [client] = found;
    if (!client) missing.add(said);
    else if (found.length > 1) notes.push(doubt(said, found));
    else if (client.returning === returning)
      notes.push(`${clientLabel(client)} já está assim, não precisa mudar.`);
    else picked.set(client.id, { kind: ChangeKind.clientMark, contactId: client.id, returning });
  }
  if (missing.size > 0)
    notes.push(
      `Não achei na sua lista de clientes: ${[...missing].join(', ')}. Confira o nome ou o número em Clientes.`,
    );
  const changes = [...picked.values()];
  if (changes.length > MAX_CLIENTS)
    notes.push(`Preparei os primeiros ${String(MAX_CLIENTS)}. Aplique e me mande os outros.`);
  return { changes: changes.slice(0, MAX_CLIENTS), notes };
}
