import type { Db } from '@app/db';

/** The emergency answer may only say "já avisei" when a push can really reach someone. */
export async function canWarn(
  deps: { db: Db; pushEnabled?: boolean },
  tenantId: string,
): Promise<boolean> {
  if (!deps.pushEnabled) return false;
  const devices = await deps.db.withTenant(tenantId, (tx) => tx.pushSubscription.count());
  return devices > 0;
}
