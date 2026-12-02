import { ChannelStatus, type Db, type Tx } from '@app/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { TenantContext } from '../auth/tenant-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { tenantOf } from '../setup/guarded.ts';

// Owner disconnects the number in the panel (owner, 02/12/2026). Conservative: the channel row and
// its conversations stay; the route goes (inbound is no longer accepted), the status is `removed`
// (the sender refuses it) and the Meta token is dropped. Meta is not asked to deregister.

const ENTITY = 'whatsapp_channel';

interface Removable {
  id: string;
  status: ChannelStatus;
}

/** The channel in use of one kind, and the id its inbound route is keyed by. */
export interface Target {
  find: (tx: Tx) => Promise<(Removable & { accountId: string | null }) | null>;
  /** Before anything changes: false aborts (the gateway could not log out). */
  beforeRemove?: (accountId: string) => Promise<boolean>;
}

export async function disconnect(
  request: FastifyRequest,
  reply: FastifyReply,
  target: Target,
): Promise<FastifyReply> {
  const tenant = tenantOf(request);
  const channel = await tenant.withTenant(target.find);
  if (!channel) return reply.code(HttpStatus.notFound).send({ error: ErrorCode.notFound });
  const proceed = channel.accountId ? await target.beforeRemove?.(channel.accountId) : true;
  if (proceed === false)
    return reply.code(HttpStatus.badGateway).send({ error: ErrorCode.whatsappFailed });
  await tenant.withTenant((tx) => markRemoved(tx, { tenant, channel }));
  if (channel.accountId) await dropRoute(request.server.db, tenant.tenantId, channel.accountId);
  return reply.send({ removed: true });
}

async function markRemoved(
  tx: Tx,
  { tenant, channel }: { tenant: TenantContext; channel: Removable },
) {
  await tx.channel.update({
    where: { id: channel.id },
    data: { status: ChannelStatus.removed, accessTokenEnc: null },
  });
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: channel.id,
    action: AuditAction.update,
    before: { status: channel.status },
    after: { status: ChannelStatus.removed },
  });
}

/** Platform table: scoped by tenant here because the client skips RLS. */
function dropRoute(db: Db, tenantId: string, accountId: string) {
  return db.client.channelRoute.deleteMany({ where: { accountId, tenantId } });
}
