import { readMediaInfo, type MediaStore } from '@app/core';
import { Prisma, type Db, type Tx } from '@app/db';

const ANONYMIZED_NAME = 'Conta encerrada';

type Eraser = (tx: Tx, tenantId: string) => Promise<{ count: number }>;

/**
 * Business tables of one tenant, children before parents (every foreign key is Restrict).
 * Kept on purpose: see `KEPT_TABLES`. The unique tenant row stays, anonymized, because those rows point to it.
 */
export const KEPT_TABLES: readonly string[] = [
  'audit_log', // append-only, no message content (RN-07)
  'ops_events', // ids and codes
  'usage_counters', // numbers only
  'referral_credits', // money owed between accounts
];

const ERASERS: readonly Eraser[] = [
  // JOR-02: the journey goes with the contact.
  (tx, tenantId) => tx.journeyEvent.deleteMany({ where: { tenantId } }),
  // H-227: the record of chat moves (ids and times only).
  (tx, tenantId) => tx.chatReschedule.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.aiUsage.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.answerRating.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.qualityReview.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.conversationScore.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.importMessage.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.importContact.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.message.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.turn.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.scheduledMessage.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.anamnesisForm.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.bookingLink.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.anamnesisSettings.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.packageEntry.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.clientPackage.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.reactivationSend.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.slotOffer.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.slotWaitlistEntry.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.contactFact.deleteMany({ where: { tenantId } }),
  // JOR-07 (H-134): the satisfaction scores go with the appointments.
  (tx, tenantId) => tx.satisfactionResponse.deleteMany({ where: { tenantId } }),
  // H-210: charges point to contacts and appointments; the sub-account key goes with the account.
  (tx, tenantId) => tx.patientCharge.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.paymentCustomer.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.paymentEvent.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.paymentAccount.deleteMany({ where: { tenantId } }),
  // The remarcação link points inside the same table: cut it first (Restrict).
  (tx, tenantId) =>
    tx.appointment.updateMany({ where: { tenantId }, data: { rescheduledFromId: null } }),
  (tx, tenantId) => tx.appointment.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.metaMessageUsage.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.inboundEvent.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.conversation.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.contact.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.channelRoute.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.channel.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.availabilityRule.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.professionalService.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.availabilityException.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.serviceDiscount.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.assistantPlaybook.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.messageTemplateVersion.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.qualityWeek.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.timeOff.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.professional.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.service.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.location.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.knowledgeChunk.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.knowledgeDocument.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.knowledgeItem.deleteMany({ where: { tenantId } }),
  // H-175, H-176: findings and tool outcomes (counts and codes) go with the account.
  (tx, tenantId) => tx.diagnosis.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.toolCall.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.pushSubscription.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.calendarIntegration.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.featureSetting.deleteMany({ where: { tenantId } }),
  (tx, tenantId) => tx.invitation.deleteMany({ where: { tenantId } }),
];

/** Erases the tenant's business rows in one transaction (RLS scopes it) and returns its member ids. */
async function eraseBusinessRows(db: Db, tenantId: string): Promise<string[]> {
  return db.withTenant(tenantId, async (tx) => {
    // Append-only for the app role: only this function (migration erase_append_only) may delete them.
    await tx.$executeRaw`select erase_closed_tenant_events(${tenantId}::uuid)`;
    for (const erase of ERASERS) await erase(tx, tenantId);
    const members = await tx.membership.findMany({ where: { tenantId }, select: { userId: true } });
    await tx.membership.deleteMany({ where: { tenantId } });
    return members.map((member) => member.userId);
  });
}

const MEDIA_BATCH = 200;
const NO_STORE = 'stored media found but R2 is not configured';

export type ObjectStore = Pick<MediaStore, 'delete'>;

/** The files go before the rows that hold their keys; if R2 refuses, tomorrow's run starts over. */
async function eraseMedia(db: Db, tenantId: string, store: ObjectStore | undefined) {
  let last: string | undefined;
  for (;;) {
    const rows = await db.withTenant(tenantId, (tx) =>
      tx.message.findMany({
        where: { NOT: { media: { equals: Prisma.DbNull } }, ...(last ? { id: { gt: last } } : {}) },
        select: { id: true, media: true },
        orderBy: { id: 'asc' },
        take: MEDIA_BATCH,
      }),
    );
    for (const key of rows.flatMap((row) => readMediaInfo(row.media)?.key ?? [])) {
      if (!store) throw new Error(NO_STORE);
      await store.delete(key);
    }
    last = rows.at(-1)?.id;
    if (rows.length < MEDIA_BATCH) return;
  }
}

export interface Erasure {
  tenantId: string;
  now: Date;
  store?: ObjectStore | undefined;
}

/**
 * RF-63: erases everything of a closed account. Files, then rows, then the owners' accounts (only users
 * with no other membership), the onboarding invite (it holds an email) and the tenant's identity.
 * Stamps `data_deleted_at` last, so a failure halfway is retried by the next run.
 */
export async function eraseTenant(db: Db, { tenantId, now, store }: Erasure): Promise<void> {
  await eraseMedia(db, tenantId, store);
  const userIds = await eraseBusinessRows(db, tenantId);
  await db.client.user.deleteMany({ where: { id: { in: userIds }, memberships: { none: {} } } });
  await db.client.onboardingInvite.deleteMany({ where: { tenantId } });
  await db.client.tenant.update({
    where: { id: tenantId },
    data: {
      name: ANONYMIZED_NAME,
      slug: `encerrada-${tenantId}`,
      logo: null,
      metadata: null,
      document: null,
      billingInvoiceUrl: null,
      onboardingProgress: {},
      businessProfile: {},
      leadFollowUpText: null,
      recoveryTexts: {},
      autoMessages: {},
      assistantName: ANONYMIZED_NAME,
      referralCode: null,
      dataDeletedAt: now,
    },
  });
}
