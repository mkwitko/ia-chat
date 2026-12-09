import { MS_PER_DAY, SatisfactionScore } from '@app/core';
import type { Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { notFound, tenantOf } from '../setup/guarded.ts';

// JOR-07 (H-134): a client answered "Poderia melhorar". The item stays on Início until someone of
// the account closes it. Score only: the patient's words, if any, stay in the conversation.

export const UNHAPPY_SEEN_PATH = '/api/home/unhappy/:id/seen';
const SHOWN = 5;
const RECENT_DAYS = 30;
const idParams = z.object({ id: z.uuid() });

export async function unhappyVisits(tx: Tx, now: Date) {
  const rows = await tx.satisfactionResponse.findMany({
    where: {
      score: SatisfactionScore.poor,
      seenAt: null,
      createdAt: { gte: new Date(now.getTime() - RECENT_DAYS * MS_PER_DAY) },
    },
    orderBy: { createdAt: 'desc' },
    take: SHOWN,
    include: {
      contact: {
        select: {
          name: true,
          phoneE164: true,
          conversations: {
            select: { id: true },
            orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
            take: 1,
          },
        },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    contactId: row.contactId,
    conversationId: row.contact.conversations[0]?.id ?? null,
    patientName: row.contact.name ?? row.contact.phoneE164,
    answeredAt: row.createdAt,
  }));
}

export async function unhappySeen(request: FastifyRequest, reply: FastifyReply) {
  const params = idParams.safeParse(request.params);
  if (!params.success) return notFound(reply);
  const tenant = tenantOf(request);
  const { count } = await tenant.withTenant((tx) =>
    tx.satisfactionResponse.updateMany({
      where: { id: params.data.id, score: SatisfactionScore.poor, seenAt: null },
      data: { seenAt: new Date() },
    }),
  );
  return count > 0 ? { seen: true } : notFound(reply);
}
