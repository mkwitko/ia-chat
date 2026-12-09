// H-170: mirrors GET /api/insights/digest; the web does not import server code. Counts only.

export const DigestAction = {
  priceNoBooking: 'price_no_booking',
  emptySlots: 'empty_slots',
} as const;
export type DigestAction = (typeof DigestAction)[keyof typeof DigestAction];

export interface Digest {
  newContacts: number;
  booked: number;
  interested: number;
  emptySlots: number;
  actions: DigestAction[];
}

const plural = (count: number, one: string, many: string) =>
  `${String(count)} ${count === 1 ? one : many}`;

/** The same sentence the Monday e-mail and push carry. */
export function digestSentence(digest: Digest): string {
  const parts = [
    plural(digest.newContacts, 'contato novo', 'contatos novos'),
    plural(digest.booked, 'marcou', 'marcaram'),
    plural(digest.interested, 'interessado ainda não marcou', 'interessados ainda não marcaram'),
    plural(digest.emptySlots, 'horário vago', 'horários vagos'),
  ];
  return `Esta semana: ${parts.join(', ')} na próxima semana.`;
}

/** A week with nothing in it shows nothing (owner, 03/12/2026: zeros only read as "broken"). */
export const hasDigest = (digest: Digest): boolean =>
  digest.newContacts + digest.booked + digest.interested + digest.emptySlots > 0;
