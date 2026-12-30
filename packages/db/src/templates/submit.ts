import {
  TEMPLATE_KINDS,
  TEMPLATE_LANGUAGE,
  toMetaBody,
  versionedName,
  type TemplateKind,
} from '@app/core';
import { TemplateSource, TemplateStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import type { RemoteTemplate, TemplateDraft, TemplateGraph } from './graph.ts';
import { VariantStep, planVariant, reuseVersion } from './plan.ts';
import { applyTemplateStatus } from './status.ts';

// H-214: every edit creates a new template at Meta with a versioned name; nothing already
// approved is touched, so the patient keeps getting the working text while Meta reviews.

const FIRST_EDIT = 2;
/** Meta calls run inside the tenant transaction; Prisma's 5 s default expired in production. */
export const TEMPLATE_TX = { timeoutMs: 60_000 } as const;
export const SUBMIT_COOLDOWN_MS = 3_600_000;

export const SubmitOutcome = {
  submitted: 'submitted',
  /** One submission per template per hour. */
  rateLimited: 'rate_limited',
  /** A version is still in review: cancel it first. */
  pending: 'pending',
  /** H-298: Meta already has this body and it cannot be put back into use. */
  duplicate: 'duplicate',
  /** H-298: this text was already approved: it is in use again, nothing was sent. */
  reused: 'reused',
} as const;
export type SubmitOutcome = (typeof SubmitOutcome)[keyof typeof SubmitOutcome];

export interface Submission {
  tenantId: string;
  wabaId: string;
  kind: TemplateKind;
  /** The text in {servico} form, already checked by templateProblems. */
  text: string;
  source: TemplateSource;
  graph: TemplateGraph;
  now: Date;
}

export async function submitTemplateText(tx: Tx, input: Submission): Promise<SubmitOutcome> {
  const baseNames = TEMPLATE_KINDS[input.kind].variants.map((one) => one.baseName);
  const rows = await tx.messageTemplateVersion.findMany({ where: { baseName: { in: baseNames } } });
  if (rows.some((row) => row.status === TemplateStatus.pending)) return SubmitOutcome.pending;
  const remote = await input.graph.templates(input.wabaId);
  const plans = plansOf(input, { rows, remote });
  if (plans.some(({ plan }) => plan.step === VariantStep.duplicate)) return SubmitOutcome.duplicate;
  const fresh = plans.filter(({ plan }) => plan.step === VariantStep.create);
  if (fresh.length > 0 && tooSoon(rows, input.now)) return SubmitOutcome.rateLimited;
  for (const { plan } of plans) if (plan.step === VariantStep.reuse) await reuseVersion(tx, plan);
  await createAll(tx, { input, rows, remote, variants: fresh.map(({ variant }) => variant) });
  return fresh.length > 0 ? SubmitOutcome.submitted : SubmitOutcome.reused;
}

type Rows = Awaited<ReturnType<Tx['messageTemplateVersion']['findMany']>>;

/** A cancelled version (disabled) does not count: the professional may fix it at once. */
const tooSoon = (rows: Rows, now: Date) =>
  rows.some(
    (row) =>
      row.status !== TemplateStatus.disabled &&
      row.submittedAt.getTime() > now.getTime() - SUBMIT_COOLDOWN_MS,
  );

const plansOf = (
  { kind, text }: Submission,
  { rows, remote }: { rows: Rows; remote: RemoteTemplate[] },
) =>
  TEMPLATE_KINDS[kind].variants.map((variant) => {
    const { baseName, suffix } = variant;
    const nextName = versionedName(baseName, nextVersion(rows, baseName));
    return { variant, plan: planVariant({ kind, baseName, suffix, text, nextName, rows, remote }) };
  });

async function createAll(
  tx: Tx,
  { variants, ...shared }: Omit<VariantInput, 'variant'> & { variants: VariantInput['variant'][] },
): Promise<void> {
  const { graph, wabaId } = shared.input;
  const created: string[] = [];
  try {
    for (const variant of variants) created.push(await submitVariant(tx, { ...shared, variant }));
  } catch (error) {
    // The earlier variants are already at Meta: take them back so the names stay free.
    for (const name of created) await graph.deleteTemplate(wabaId, name).catch(noop);
    throw error;
  }
}

const noop = () => undefined;

interface VariantInput {
  input: Submission;
  variant: (typeof TEMPLATE_KINDS)[TemplateKind]['variants'][number];
  rows: { baseName: string; version: number }[];
  /** The WABA's templates: a name already at Meta without a row here is adopted, not resent. */
  remote: RemoteTemplate[];
}

function nextVersion(rows: VariantInput['rows'], baseName: string): number {
  const latest = Math.max(1, ...rows.filter((r) => r.baseName === baseName).map((r) => r.version));
  return Math.max(FIRST_EDIT, latest + 1);
}

async function submitVariant(
  tx: Tx,
  { input, variant, rows, remote }: VariantInput,
): Promise<string> {
  const { baseName, suffix, source } = variant;
  const version = nextVersion(rows, baseName);
  const name = versionedName(baseName, version);
  const { marketing } = TEMPLATE_KINDS[input.kind];
  const made = toMetaBody(input.text, suffix);
  const buttons = source.buttons ? [...source.buttons] : [];
  const created = await createOrAdopt(input, {
    remote,
    draft: { name, body: made.body, example: made.example, buttons, marketing },
  });
  await tx.messageTemplateVersion.create({
    data: {
      tenantId: input.tenantId,
      baseName,
      version,
      name,
      language: TEMPLATE_LANGUAGE,
      body: made.body,
      params: made.params,
      buttons,
      source: input.source,
      metaTemplateId: created.id,
      submittedAt: input.now,
    },
  });
  // Meta may approve at once: the same path as the webhook.
  await applyTemplateStatus(tx, {
    tenantId: input.tenantId,
    name,
    metaStatus: created.status,
    now: input.now,
  });
  return name;
}

/** A failed earlier run may have created the template at Meta and lost the row (21/12/2026). */
async function createOrAdopt(
  input: Submission,
  { remote, draft }: { remote: RemoteTemplate[]; draft: Omit<TemplateDraft, 'language'> },
): Promise<{ id: string; status: string }> {
  const existing = remote.find(
    (one) => one.name === draft.name && one.language === TEMPLATE_LANGUAGE,
  );
  return (
    existing ?? input.graph.createTemplate(input.wabaId, { ...draft, language: TEMPLATE_LANGUAGE })
  );
}

/** "Cancelar envio": the version in review is deleted at Meta, or only disabled here if Meta refuses. */
export async function cancelPendingTemplate(
  tx: Tx,
  input: { kind: TemplateKind; wabaId: string; graph: TemplateGraph; now: Date },
): Promise<number> {
  const baseNames = TEMPLATE_KINDS[input.kind].variants.map((one) => one.baseName);
  const pending = await tx.messageTemplateVersion.findMany({
    where: { baseName: { in: baseNames }, status: TemplateStatus.pending },
  });
  for (const row of pending) {
    await input.graph.deleteTemplate(input.wabaId, row.name).catch(noop);
    await tx.messageTemplateVersion.update({
      where: { id: row.id },
      data: { status: TemplateStatus.disabled, decidedAt: input.now },
    });
  }
  return pending.length;
}
