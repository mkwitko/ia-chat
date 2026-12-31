import { NoticeGroup } from '@app/core';
import type { Db } from '@app/db';
import { NotifyReason } from './reasons.ts';

// H-303: what the professional turned off. A reason that is not here cannot be turned off.
const GROUP_OF: Partial<Readonly<Record<NotifyReason, NoticeGroup>>> = {
  [NotifyReason.clientStillWaiting]: NoticeGroup.doorAgain,
  [NotifyReason.handoffReminder]: NoticeGroup.handoffAgain,
  [NotifyReason.clientArrived]: NoticeGroup.arrived,
  [NotifyReason.visitMoved]: NoticeGroup.agenda,
  [NotifyReason.clientAbsent]: NoticeGroup.agenda,
  [NotifyReason.chatBooked]: NoticeGroup.agenda,
  [NotifyReason.clientUpset]: NoticeGroup.unhappy,
  [NotifyReason.unhappyVisit]: NoticeGroup.unhappy,
  [NotifyReason.looksPersonal]: NoticeGroup.personal,
  [NotifyReason.noShow]: NoticeGroup.notSent,
  [NotifyReason.leadFollowUp]: NoticeGroup.notSent,
  [NotifyReason.reviewRequest]: NoticeGroup.notSent,
  [NotifyReason.waitlistSlot]: NoticeGroup.notSent,
};

export async function isMuted(db: Db, tenantId: string, reason: NotifyReason): Promise<boolean> {
  const group = GROUP_OF[reason];
  if (!group) return false;
  const { mutedNotices } = await db.withTenant(tenantId, (tx) =>
    tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { mutedNotices: true } }),
  );
  return mutedNotices.includes(group);
}
