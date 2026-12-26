import { createBusinessClient } from '@app/channels';
import {
  ChannelKind,
  ChannelStatus,
  TEMPLATE_TX,
  TenantStatus,
  stoppedTemplates,
  sweepPendingTemplates,
  syncDefaultTemplates,
  type Db,
  type TemplateGraph,
} from '@app/db';
import { AlertEvent, type Alert } from '@app/observability';

// H-214: the two template jobs, tenant by tenant (RLS: one tenant per transaction).

const SYNC_FAILED = 'template_sync';
/** H-259: Meta paused or disabled a template the reminders use. */
const STOPPED = 'template_stopped';

export const TemplateJob = { status: 'status', defaults: 'defaults' } as const;
export type TemplateJob = (typeof TemplateJob)[keyof typeof TemplateJob];

export interface TemplateSweepDeps {
  db: Db;
  alert: Alert;
  now: Date;
  /** The client of a channel (its own token); null when there is no token to use. */
  graphFor: (encryptedToken: string | null) => TemplateGraph | null;
  job: TemplateJob;
  /** Tests: only this tenant. */
  onlyTenantId?: string;
}

export const metaGraph = (accessToken: string): TemplateGraph =>
  createBusinessClient({ accessToken });

/** How many versions were checked (status job) or submitted (defaults job), in total. */
export async function sweepTemplates(deps: TemplateSweepDeps): Promise<number> {
  const tenants = await deps.db.client.tenant.findMany({
    where: {
      status: { not: TenantStatus.cancelled },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: { id: true },
  });
  let total = 0;
  for (const { id: tenantId } of tenants) {
    try {
      total += await sweepTenant(deps, tenantId);
    } catch (error) {
      deps.alert(AlertEvent.jobFailed, { tenantId, code: SYNC_FAILED }, error);
    }
  }
  return total;
}

function sweepTenant(deps: TemplateSweepDeps, tenantId: string): Promise<number> {
  return deps.db.withTenant(
    tenantId,
    async (tx) => {
      const channel = await tx.channel.findFirst({
        where: {
          kind: ChannelKind.cloud_api,
          wabaId: { not: null },
          status: { not: ChannelStatus.removed },
        },
        orderBy: { updatedAt: 'desc' },
      });
      const graph = deps.graphFor(channel?.accessTokenEnc ?? null);
      if (!channel?.wabaId || !graph) return 0;
      const input = { tenantId, wabaId: channel.wabaId, graph, now: deps.now };
      if (deps.job === TemplateJob.status) return sweepPendingTemplates(tx, input);
      if ((await stoppedTemplates(tx, input)) > 0)
        deps.alert(AlertEvent.jobFailed, { tenantId, code: STOPPED });
      return syncDefaultTemplates(tx, input);
    },
    TEMPLATE_TX,
  );
}
