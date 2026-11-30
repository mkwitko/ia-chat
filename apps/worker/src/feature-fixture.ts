import type { Feature } from '@app/core';
import { Plan, type Db } from '@app/db';

/** Tests: puts the tenant on Pro and saves the owner's "on" for the feature (Recursos, H-51). */
export async function turnOnFeature(db: Db, tenantId: string, feature: Feature): Promise<void> {
  await db.client.tenant.update({ where: { id: tenantId }, data: { plan: Plan.pro } });
  await db.withTenant(tenantId, (tx) =>
    tx.featureSetting.upsert({
      where: { tenantId_feature: { tenantId, feature } },
      create: { tenantId, feature, enabled: true },
      update: { enabled: true },
    }),
  );
}
