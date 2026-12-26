import {
  Feature,
  SatisfactionScore,
  parseBusinessProfile,
  satisfactionThanks,
  satisfactionThanksWithReview,
} from '@app/core';
import { Prisma, featureEnabledIn, type Tx } from '@app/db';
import { NotifyReason } from '../notify/index.ts';
import { sendProactive } from '../waitlist/proactive.ts';
import { askForReview } from './review-request.ts';
import { isolated } from '../waitlist/tenants.ts';
import type { SatisfactionDeps } from './satisfaction.ts';

// JOR-07 (H-134, H-189): the reply to an answer, written by code. Every answer gets thanks plus the
// review link under H-48 (switch on, link in the profile, one per appointment, one per client in
// 90 days), else thanks alone: the link never depends on the score (review gating is forbidden by
// Google). "Poderia melhorar" also sends a private notice to the professional (push and the Início
// item). Nothing is tied to the answer: no discount, no gift.

const MAX_PER_RUN = 5;

interface Pending {
  id: string;
  score: number;
  appointmentId: string;
  contactId: string;
}

export async function actOnAnswers(deps: SatisfactionDeps, tenantId: string): Promise<number> {
  const { pending, link } = await deps.db.withTenant(tenantId, async (tx) => ({
    pending: await tx.satisfactionResponse.findMany({
      where: { handledAt: null },
      orderBy: { createdAt: 'asc' },
      take: MAX_PER_RUN,
      select: { id: true, score: true, appointmentId: true, contactId: true },
    }),
    link: await reviewLink(tx, tenantId),
  }));
  let handled = 0;
  for (const response of pending) {
    const done = await isolated(
      deps,
      tenantId,
      deps.db.withTenant(tenantId, (tx) => handle(tx, { deps, tenantId, response, link })),
    );
    if (!done) continue;
    handled += 1;
    if (response.score === SatisfactionScore.poor && done.conversationId)
      await deps.notify({
        tenantId,
        conversationId: done.conversationId,
        reason: NotifyReason.unhappyVisit,
      });
  }
  return handled;
}

/** The review link, only with the H-48 switch on and a link in the profile. */
async function reviewLink(tx: Tx, tenantId: string): Promise<string | null> {
  if (!(await featureEnabledIn(tx, tenantId, Feature.reviewRequest))) return null;
  const { businessProfile } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { businessProfile: true },
  });
  return parseBusinessProfile(businessProfile).reviewLink ?? null;
}

interface Handle {
  deps: SatisfactionDeps;
  tenantId: string;
  response: Pending;
  link: string | null;
}

async function handle(tx: Tx, { deps, tenantId, response, link }: Handle) {
  const held = await tx.$queryRaw<{ id: string }[]>(
    Prisma.sql`select id from satisfaction_responses where id = ${response.id}::uuid
      and handled_at is null for update skip locked`,
  );
  if (held.length === 0) return null;
  const { contactId, appointmentId, score } = response;
  const review = link
    ? await askForReview(tx, {
        deps,
        tenantId,
        appointment: { id: appointmentId, contactId },
        text: satisfactionThanksWithReview(score, link),
      })
    : null;
  const reply =
    review ??
    (await sendProactive(tx, {
      message: { tenantId, contactId, text: satisfactionThanks(score), now: deps.now },
      channel: deps.channel,
    }));
  await tx.satisfactionResponse.update({
    where: { id: response.id },
    data: { handledAt: deps.now },
  });
  return { conversationId: reply.conversationId ?? (await conversationOf(tx, contactId)) };
}

async function conversationOf(tx: Tx, contactId: string): Promise<string | null> {
  const conversation = await tx.conversation.findFirst({
    where: { contactId },
    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
    select: { id: true },
  });
  return conversation?.id ?? null;
}
