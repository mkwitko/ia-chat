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
  const since = input.now.getTime() - SUBMIT_COOLDOWN_MS;
  // A cancelled version (disabled) does not count: the professional may fix it at once.
  if (
    rows.some((row) => row.status !== TemplateStatus.disabled && row.submittedAt.getTime() > since)
  )
    return SubmitOutcome.rateLimited;
  const created: string[] = [];
  const remote = await input.graph.templates(input.wabaId);
  try {
    for (const variant of TEMPLATE_KINDS[input.kind].variants) {
      const name = await submitVariant(tx, { input, variant, rows, remote });
      created.push(name);
    }
  } catch (error) {
    // The earlier variants are already at Meta: take them back so the names stay free.
    for (const name of created) await input.graph.deleteTemplate(input.wabaId, name).catch(noop);
    throw error;
  }
  return SubmitOutcome.submitted;
}

const noop = () => undefined;

interface VariantInput {
  input: Submission;
  variant: (typeof TEMPLATE_KINDS)[TemplateKind]['variants'][number];
  rows: { baseName: string; version: number }[];
  /** The WABA's templates: a name already at Meta without a row here is adopted, not resent. */
  remote: RemoteTemplate[];
}

async function submitVariant(
  tx: Tx,
  { input, variant, rows, remote }: VariantInput,
): Promise<string> {
  const { baseName, suffix, source } = variant;
  const latest = Math.max(1, ...rows.filter((r) => r.baseName === baseName).map((r) => r.version));
  const version = Math.max(FIRST_EDIT, latest + 1);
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
