import type { Tx } from '../index.ts';

/**
 * Already a client: any appointment on file, past or cancelled too, or marked by the professional
 * as someone they saw before the system (H-281, H-283).
 */
export async function isKnownClient(tx: Tx, contactId: string): Promise<boolean> {
  const marked = await tx.contact.findFirst({
    where: { id: contactId, returningClient: true },
    select: { id: true },
  });
  if (marked) return true;
  const booked = await tx.appointment.findFirst({ where: { contactId }, select: { id: true } });
  return booked !== null;
}
