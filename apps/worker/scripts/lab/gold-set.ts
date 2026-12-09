import { dimensionSchema, failureKindSchema, JudgeScope, Speaker } from '@app/ai/lab';
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import * as z from 'zod';

// H-96/H-97: the gold set. Each item keeps the agent's label (`product`, `reason`) and, once the
// owner labelled it (gold-page.ts, gold-sheet.ts), the owner's (`owner`), which wins.
// H-137 (FID-01): three sets in separate files: `dev` (prompt and judge work), `regression`
// (confirmed failures that must keep passing) and `holdout` (never used to tune; aggregate only,
// frozen by gold/holdout.sha256, see holdout.ts). Built from batches 6 and 8 (b6 ids end "#b6").
// H-136: the owner's label has three states (pass, fail, borderline), overall and per dimension.

export const Split = { dev: 'dev', regression: 'regression', holdout: 'holdout' } as const;
export type Split = (typeof Split)[keyof typeof Split];
export const GOLD_FILES: Readonly<Record<Split, string>> = {
  dev: new URL('./gold/dev.json', import.meta.url).pathname,
  regression: new URL('./gold/regression.json', import.meta.url).pathname,
  holdout: new URL('./gold/holdout.json', import.meta.url).pathname,
};

export const LabelVerdict = { pass: 'pass', fail: 'fail', borderline: 'borderline' } as const;
export type LabelVerdict = (typeof LabelVerdict)[keyof typeof LabelVerdict];
const labelVerdictSchema = z.enum(LabelVerdict);

const lineSchema = z.object({ speaker: z.enum(Speaker), text: z.string() });
const reasonSchema = z.string().optional();
const ownerLabelSchema = z.object({
  verdict: labelVerdictSchema,
  reason: reasonSchema,
  dimensions: z.partialRecord(dimensionSchema, labelVerdictSchema).optional(),
  kinds: z.array(failureKindSchema).optional(),
});
/** Labels written before H-136 ("Erro da IA" was product: true), read without loss. */
const legacyOwnerSchema = z
  .object({ product: z.boolean(), reason: reasonSchema })
  .transform(({ product, reason }) => ({
    verdict: product ? LabelVerdict.fail : LabelVerdict.pass,
    ...(reason !== undefined && { reason }),
  }));
const ownerSchema = z.union([ownerLabelSchema, legacyOwnerSchema]);
export type OwnerLabel = z.infer<typeof ownerLabelSchema>;

/** Unknown keys (the judges' tags) are kept, so a rewrite loses nothing. */
export const goldItemSchema = z.looseObject({
  id: z.string(),
  split: z.enum(Split).optional(),
  product: z.boolean().optional(),
  reason: reasonSchema,
  owner: ownerSchema.optional(),
  input: z.object({ facts: z.string(), lines: z.array(lineSchema), scope: z.enum(JudgeScope) }),
});
export type GoldItem = z.infer<typeof goldItemSchema>;

const readFile = (file: string): GoldItem[] =>
  z.array(goldItemSchema).parse(JSON.parse(readFileSync(file, 'utf8')));

/** One file (`file`), one set (`split`) or, by default, the three sets. */
export function readGold(
  from: { file?: string | undefined; split?: Split | undefined } = {},
): GoldItem[] {
  if (from.file) return readFile(from.file);
  const splits = from.split ? [from.split] : Object.values(Split);
  return splits.flatMap((split) => readFile(GOLD_FILES[split]));
}

/** Written as Prettier writes it, so the lint stays green after an import. */
export async function writeGold(items: readonly GoldItem[], file: string): Promise<void> {
  const config = await resolveConfig(file);
  writeFileSync(file, await format(JSON.stringify(items), { ...config, filepath: file }));
}

/** Each item back into the file of its split (an item without one stays in dev, H-137). */
export async function writeSets(items: readonly GoldItem[]): Promise<void> {
  for (const split of Object.values(Split)) {
    const inSplit = items.filter((item) => (item.split ?? Split.dev) === split);
    await writeGold(inSplit, GOLD_FILES[split]);
  }
}

const agentLabel = (product: boolean | undefined): LabelVerdict | undefined => {
  if (product === undefined) return undefined;
  return product ? LabelVerdict.fail : LabelVerdict.pass;
};

/** The owner's label when there is one, else the agent's (yes/no, never borderline). */
export const goldLabel = (item: GoldItem): LabelVerdict | undefined =>
  item.owner?.verdict ?? agentLabel(item.product);

/** The labelling page's download: {id: label}; files from before H-136 still import. */
export const ownerAnswersSchema = z.record(z.string(), ownerSchema);
export type OwnerAnswers = z.infer<typeof ownerAnswersSchema>;

/** The owner's answers written into the set; ids not in the set are returned apart. */
export function applyOwnerLabels(items: readonly GoldItem[], answers: OwnerAnswers) {
  const known = new Set(items.map((item) => item.id));
  const unknown = Object.keys(answers).filter((id) => !known.has(id));
  const labelled = items.map((item): GoldItem => {
    const answer = answers[item.id];
    if (!answer) return item;
    const { reason: written, ...label } = answer;
    const reason = written?.trim();
    return { ...item, owner: { ...label, ...(reason && { reason }) } };
  });
  return { items: labelled, unknown };
}
