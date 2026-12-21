import { parseTemplateStatusChanges } from '@app/channels';
import { applyTemplateStatus, type Db } from '@app/db';

/**
 * H-214: `message_template_status_update` names only the client's WABA, which routes like a phone
 * number (channel_routes). An approval switches the sending to the new template version; a
 * rejection keeps the old one. A body that is not ours to read is skipped.
 */
export async function applyTemplateStatusWebhook(db: Db, body: Buffer): Promise<number> {
  let applied = 0;
  for (const change of safeChanges(body)) {
    const route = await db.client.channelRoute.findUnique({ where: { accountId: change.wabaId } });
    if (!route) continue;
    const row = await db.withTenant(route.tenantId, (tx) =>
      applyTemplateStatus(tx, {
        tenantId: route.tenantId,
        name: change.name,
        metaStatus: change.event,
        reason: change.reason,
        now: new Date(),
      }),
    );
    if (row) applied += 1;
  }
  return applied;
}

function safeChanges(body: Buffer) {
  try {
    return parseTemplateStatusChanges(body);
  } catch {
    return [];
  }
}
