import { TEMPLATE_LANGUAGE, defaultText, toMetaBody, type TemplateKind } from '@app/core';
import { TemplateStatus } from '../../generated/prisma/enums.ts';
import type { Tx } from '../index.ts';
import type { RemoteTemplate } from './graph.ts';
import { templateStatusOf } from './status.ts';

// H-298: Meta refuses a template whose body equals another one's, so the check runs here before
// anything is sent. A text of this same message that Meta already approved goes back into use.

export const VariantStep = { create: 'create', reuse: 'reuse', duplicate: 'duplicate' } as const;

/** `rowId` null: the signup template, used when no version is active. */
export type VariantPlan =
  | { step: typeof VariantStep.create }
  | { step: typeof VariantStep.reuse; baseName: string; rowId: string | null }
  | { step: typeof VariantStep.duplicate };

interface OwnRow {
  id: string;
  baseName: string;
  name: string;
  params: string[];
}

export interface PlanInput {
  kind: TemplateKind;
  baseName: string;
  suffix: string;
  text: string;
  /** The name the new version would get: one already at Meta is adopted (submit.ts). */
  nextName: string;
  rows: readonly OwnRow[];
  remote: readonly RemoteTemplate[];
}

const SPACES = /\s+/g;
const sameBody = (a: string, b: string) =>
  a.replace(SPACES, ' ').trim() === b.replace(SPACES, ' ').trim();
const sameList = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

export function planVariant(input: PlanInput): VariantPlan {
  const { baseName, rows, nextName } = input;
  const made = toMetaBody(input.text, input.suffix);
  const inLanguage = input.remote.filter((one) => one.language === TEMPLATE_LANGUAGE);
  if (inLanguage.some((one) => one.name === nextName)) return { step: VariantStep.create };
  const twins = inLanguage.filter((one) => sameBody(one.body, made.body));
  if (twins.length === 0) return { step: VariantStep.create };
  const approved = new Set(
    twins
      .filter(({ status }) => templateStatusOf(status) === TemplateStatus.approved)
      .map(({ name }) => name),
  );
  const row = rows.find(
    (one) =>
      one.baseName === baseName && approved.has(one.name) && sameList(one.params, made.params),
  );
  if (row) return { step: VariantStep.reuse, baseName, rowId: row.id };
  const byDefault = toMetaBody(defaultText(input.kind), input.suffix);
  // The signup template is filled in the default's order: "{data} às {servico}" is another text.
  const isDefault = sameBody(byDefault.body, made.body) && sameList(byDefault.params, made.params);
  if (isDefault && approved.has(baseName))
    return { step: VariantStep.reuse, baseName, rowId: null };
  return { step: VariantStep.duplicate };
}

/** Puts an approved text back into use: no new review. */
export async function reuseVersion(
  tx: Tx,
  { baseName, rowId }: { baseName: string; rowId: string | null },
): Promise<void> {
  await tx.messageTemplateVersion.updateMany({
    where: { baseName, active: true },
    data: { active: false },
  });
  if (rowId)
    await tx.messageTemplateVersion.update({ where: { id: rowId }, data: { active: true } });
}
