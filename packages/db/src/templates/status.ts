import { TemplateStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';

// H-214: how a status that Meta reports (webhook or GET) changes a version. An approval moves
// the sending to the new version; a rejection never takes the working version away.

const META_STATUS: Readonly<Record<string, TemplateStatus>> = {
  APPROVED: TemplateStatus.approved,
  REINSTATED: TemplateStatus.approved,
  PENDING: TemplateStatus.pending,
  IN_APPEAL: TemplateStatus.pending,
  REJECTED: TemplateStatus.rejected,
  PAUSED: TemplateStatus.paused,
  DISABLED: TemplateStatus.disabled,
};
const NO_REASON = 'NONE';
const DECIDED: ReadonlySet<TemplateStatus> = new Set([
  TemplateStatus.approved,
  TemplateStatus.rejected,
  TemplateStatus.paused,
  TemplateStatus.disabled,
]);

/** null: an event we do not act on (archived, flagged, deleted...). */
export const templateStatusOf = (metaStatus: string): TemplateStatus | null =>
  META_STATUS[metaStatus.toUpperCase()] ?? null;

export interface StatusUpdate {
  tenantId: string;
  /** The name at Meta, unique per client. */
  name: string;
  metaStatus: string;
  /** Meta's reason code, kept for a rejection only. */
  reason?: string | undefined;
  now: Date;
}

/** The version row the update is about, or null (the signup template or an event not ours). */
export async function applyTemplateStatus(tx: Tx, update: StatusUpdate) {
  const status = templateStatusOf(update.metaStatus);
  if (!status) return null;
  const row = await tx.messageTemplateVersion.findUnique({
    where: { tenantId_name: { tenantId: update.tenantId, name: update.name } },
  });
  if (!row) return null;
  const rejected = status === TemplateStatus.rejected;
  const reason = update.reason && update.reason !== NO_REASON ? update.reason : null;
  await tx.messageTemplateVersion.update({
    where: { id: row.id },
    data: {
      status,
      rejectionReason: rejected ? reason : null,
      decidedAt: DECIDED.has(status) ? update.now : null,
      // A version Meta paused or disabled cannot send: the default (or the older one) takes over.
      ...(status !== TemplateStatus.approved && row.active ? { active: false } : {}),
    },
  });
  if (status === TemplateStatus.approved) await activate(tx, row);
  return { ...row, status };
}

/** Only a newer version takes over: a late approval of an old one changes nothing. */
async function activate(
  tx: Tx,
  row: { id: string; tenantId: string; baseName: string; version: number },
): Promise<void> {
  const current = await tx.messageTemplateVersion.findFirst({
    where: { baseName: row.baseName, active: true },
  });
  if (current && current.version >= row.version) return;
  if (current)
    await tx.messageTemplateVersion.update({ where: { id: current.id }, data: { active: false } });
  await tx.messageTemplateVersion.update({ where: { id: row.id }, data: { active: true } });
}
