import { TEMPLATE_KINDS, defaultText, toMetaBody, type TemplateKind } from '@app/core';
import { TemplateSource, TemplateStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import type { TemplateGraph } from './graph.ts';
import { applyTemplateStatus, templateStatusOf } from './status.ts';
import { SubmitOutcome, submitTemplateText } from './submit.ts';

// H-214: the two jobs that keep a tenant's templates true to Meta.

export interface TemplateSyncInput {
  tenantId: string;
  wabaId: string;
  graph: TemplateGraph;
  now: Date;
}

/** Webhook field not subscribed, or a lost event: ask Meta about every version in review. */
export async function sweepPendingTemplates(tx: Tx, input: TemplateSyncInput): Promise<number> {
  const pending = await tx.messageTemplateVersion.findMany({
    where: { status: TemplateStatus.pending, metaTemplateId: { not: null } },
  });
  for (const row of pending) {
    const info = await input.graph.templateInfo(row.metaTemplateId ?? '');
    await applyTemplateStatus(tx, {
      tenantId: input.tenantId,
      name: row.name,
      metaStatus: info.status,
      reason: info.reason,
      now: input.now,
    });
  }
  return pending.length;
}

const STOPPED: ReadonlySet<TemplateStatus> = new Set([
  TemplateStatus.paused,
  TemplateStatus.disabled,
]);

/**
 * H-259: a template Meta stopped after approving it (many people blocked the sender) is told only
 * by webhook, which may be off. Once a day the versions in use follow Meta's list. Returns how many
 * templates of ours are stopped there, the signup ones included: outside the 24 h window nothing
 * goes out through them.
 */
export async function stoppedTemplates(tx: Tx, input: TemplateSyncInput): Promise<number> {
  const remote = await input.graph.templates(input.wabaId);
  const stopped = remote.filter(({ status }) => {
    const known = templateStatusOf(status);
    return known !== null && STOPPED.has(known);
  });
  const names = new Set(
    Object.values(TEMPLATE_KINDS).flatMap(({ variants }) => variants.map((one) => one.baseName)),
  );
  const active = await tx.messageTemplateVersion.findMany({ where: { active: true } });
  const replaced = new Set(active.map((row) => row.baseName));
  let count = 0;
  for (const { name, status } of stopped) {
    const version = active.find((row) => row.name === name);
    if (version) {
      const { tenantId, now } = input;
      await applyTemplateStatus(tx, { tenantId, name, metaStatus: status, now });
    }
    if (version || (names.has(name) && !replaced.has(name))) count += 1;
  }
  return count;
}

const META_APPROVED = 'APPROVED';
const normal = (text: string) => text.trim();

/**
 * When the code default of a template differs from what the tenant sends (the pilot still has
 * the old confirmation), the default goes to Meta as a new version. A tenant that wrote its own
 * text, or has a version in review, or already tried this default, is left alone.
 */
export async function syncDefaultTemplates(tx: Tx, input: TemplateSyncInput): Promise<number> {
  const rows = await tx.messageTemplateVersion.findMany();
  const remote = await input.graph.templates(input.wabaId);
  let submitted = 0;
  for (const kind of Object.keys(TEMPLATE_KINDS) as TemplateKind[]) {
    if (!outdated(kind, rows, remote)) continue;
    const outcome = await submitTemplateText(tx, {
      ...input,
      kind,
      text: defaultText(kind),
      source: TemplateSource.system,
    });
    if (outcome === SubmitOutcome.submitted) submitted += 1;
  }
  return submitted;
}

type Rows = Awaited<ReturnType<Tx['messageTemplateVersion']['findMany']>>;

function outdated(
  kind: TemplateKind,
  rows: Rows,
  remote: Awaited<ReturnType<TemplateGraph['templates']>>,
): boolean {
  const own = rows.filter((row) =>
    TEMPLATE_KINDS[kind].variants.some((variant) => variant.baseName === row.baseName),
  );
  if (own.some((row) => row.status === TemplateStatus.pending)) return false;
  if (own.some((row) => row.active && row.source === TemplateSource.user)) return false;
  return TEMPLATE_KINDS[kind].variants.some((variant) => {
    const wanted = normal(toMetaBody(defaultText(kind), variant.suffix).body);
    if (own.some((row) => row.baseName === variant.baseName && normal(row.body) === wanted))
      return false;
    const active = own.find((row) => row.baseName === variant.baseName && row.active);
    const live =
      active?.body ??
      remote.find((one) => one.name === variant.baseName && one.status === META_APPROVED)?.body;
    return live !== undefined && normal(live) !== wanted;
  });
}
