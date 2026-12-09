import { DigestAction, type WeeklyDigest } from '@app/db';

// H-170: the weekly digest in pt-BR (RN-56) for the e-mail and the push. Counts only: no name, no
// message text (RN-38), no percentage, no promise of gain (RF-71).

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

/** "Esta semana: N contatos novos, N marcaram, N interessados ainda não marcaram, N horários vagos...". */
export function digestSentence(digest: WeeklyDigest): string {
  const parts = [
    plural(digest.newContacts, 'contato novo', 'contatos novos'),
    plural(digest.booked, 'marcou', 'marcaram'),
    plural(digest.interested, 'interessado ainda não marcou', 'interessados ainda não marcaram'),
    plural(digest.emptySlots, 'horário vago', 'horários vagos'),
  ];
  return `Esta semana: ${parts.join(', ')} na próxima semana.`;
}

const PRICE_PATH = '/resultados/perguntar?pergunta=price_no_booking';
const AGENDA_PATH = '/agenda';

const ACTIONS = {
  [DigestAction.priceNoBooking]: {
    label: 'Ver quem perguntou o preço e não marcou',
    path: PRICE_PATH,
  },
  [DigestAction.emptySlots]: { label: 'Ver os horários vagos', path: AGENDA_PATH },
} satisfies Record<DigestAction, { label: string; path: string }>;

/** One "label: link" line per suggested action. */
export function digestActionLines(digest: WeeklyDigest, panelUrl: string): string[] {
  return digest.actions.map(
    (action) => `${ACTIONS[action].label}: ${panelUrl}${ACTIONS[action].path}`,
  );
}
