import { randomUUID } from 'node:crypto';
import { BOOKING_LINK_TTL_DAYS, MS_PER_DAY, bookingSecret, hashSecret } from '@app/core';
import { AppointmentStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// H-83: the personal booking link of one contact, made by the panel or by the assistant
// (enviar_link_agendamento). A live link (not expired, nothing booked through it) is reused
// when the key lets us derive its secret again; otherwise a new one is made.

export interface LinkRequest {
  tenantId: string;
  contactId: string;
  now: Date;
  /** META_TOKEN_KEY: derives the secret from the id; absent, the secret is random. */
  key: string | undefined;
}

const SEPARATOR = '.';
const tokenOf = (tenantId: string, secret: string) => `${tenantId}${SEPARATOR}${secret}`;

/** The token of the contact's live link, or of a new one. Never logged, never stored. */
export async function bookingLinkFor(tx: Tx, req: LinkRequest): Promise<string> {
  const reused = req.key ? await liveToken(tx, req, req.key) : null;
  if (reused) return reused;
  const id = randomUUID();
  const secret = bookingSecret(id, req.key);
  await tx.bookingLink.create({
    data: {
      id,
      tenantId: req.tenantId,
      contactId: req.contactId,
      secretHash: hashSecret(secret),
      expiresAt: new Date(req.now.getTime() + BOOKING_LINK_TTL_DAYS * MS_PER_DAY),
    },
  });
  return tokenOf(req.tenantId, secret);
}

async function liveToken(tx: Tx, req: LinkRequest, key: string): Promise<string | null> {
  const live = await tx.bookingLink.findMany({
    where: { contactId: req.contactId, appointmentId: null, expiresAt: { gt: req.now } },
    orderBy: { createdAt: 'desc' },
    select: { id: true, secretHash: true },
  });
  // A link made without the key (or with another one) cannot be derived again: skipped.
  for (const link of live) {
    const secret = bookingSecret(link.id, key);
    if (hashSecret(secret) === link.secretHash) return tokenOf(req.tenantId, secret);
  }
  return null;
}

export function findBookingLink(tx: Tx, secret: string) {
  return tx.bookingLink.findUnique({
    where: { secretHash: hashSecret(secret) },
    select: {
      id: true,
      contactId: true,
      expiresAt: true,
      appointmentId: true,
      appointment: {
        select: { status: true, startsAt: true, service: { select: { name: true } } },
      },
    },
  });
}

export type FoundLink = NonNullable<Awaited<ReturnType<typeof findBookingLink>>>;

/** The live booking made through the link; a cancelled one frees the link again. */
export function liveBooking(link: FoundLink) {
  const booked = link.appointment;
  return booked && booked.status !== AppointmentStatus.cancelled ? booked : null;
}
