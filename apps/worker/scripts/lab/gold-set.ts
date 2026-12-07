import { JudgeScope, Speaker } from '@app/ai/lab';
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import * as z from 'zod';

// H-96/H-97: the gold set's file. Each item keeps the agent's label (`product`, `reason`) and,
// once the owner labelled it on the gold page (gold-page.ts), the owner's (`owner`), which wins.
// H-98: the default set is batch 8 (gold/b8.json), judged in the run by the paid judge, so each
// input is exactly what that judge read (tool results and database line); b6 stays for --file.

export const GOLD_FILE = new URL('./gold/b8.json', import.meta.url).pathname;
export const Split = { dev: 'dev', holdout: 'holdout' } as const;

const lineSchema = z.object({ speaker: z.enum(Speaker), text: z.string() });
const ownerSchema = z.object({ product: z.boolean(), reason: z.string().optional() });

/** Unknown keys (the judges' tags) are kept, so a rewrite loses nothing. */
const goldItemSchema = z.looseObject({
  id: z.string(),
  split: z.enum(Split).optional(),
  product: z.boolean().optional(),
  reason: z.string().optional(),
  owner: ownerSchema.optional(),
  input: z.object({ facts: z.string(), lines: z.array(lineSchema), scope: z.enum(JudgeScope) }),
});
export type GoldItem = z.infer<typeof goldItemSchema>;

export const readGold = (file = GOLD_FILE): GoldItem[] =>
  z.array(goldItemSchema).parse(JSON.parse(readFileSync(file, 'utf8')));

/** Written as Prettier writes it, so the lint stays green after an import. */
export async function writeGold(items: readonly GoldItem[], file = GOLD_FILE): Promise<void> {
  const config = await resolveConfig(file);
  writeFileSync(file, await format(JSON.stringify(items), { ...config, filepath: file }));
}

/** Product failure yes/no: the owner's label when there is one, else the agent's. */
export const goldLabel = (item: GoldItem): boolean | undefined =>
  item.owner?.product ?? item.product;

/** The gold page's download: {id: {product, reason?}} ("Erro da IA" is product: true). */
export const ownerAnswersSchema = z.record(z.string(), ownerSchema);
export type OwnerAnswers = z.infer<typeof ownerAnswersSchema>;

/** The owner's answers written into the set; ids not in the set are returned apart. */
export function applyOwnerLabels(items: readonly GoldItem[], answers: OwnerAnswers) {
  const known = new Set(items.map((item) => item.id));
  const unknown = Object.keys(answers).filter((id) => !known.has(id));
  const labelled = items.map((item) => {
    const answer = answers[item.id];
    if (!answer) return item;
    const reason = answer.reason?.trim();
    return { ...item, owner: { product: answer.product, ...(reason && { reason }) } };
  });
  return { items: labelled, unknown };
}

const PLACEHOLDER = '__GOLD_DATA__';
/** Inside <script>, "<" could close the tag: JSON allows it escaped. */
const LT = /</gu;
const LT_ESCAPED = String.raw`\u003c`;

/** The page styles by role key (patient, clinic, tool), not by the speaker's label. */
const ROLE = new Map(Object.entries(Speaker).map(([key, label]) => [label, key]));

/** The gold page (gold/page.html) with the judge's input of each item; no label goes in. */
export function goldPage(items: readonly GoldItem[], template: string): string {
  const shown = items.map(({ id, input }) => ({
    id,
    facts: input.facts,
    lines: input.lines.map((line) => ({ speaker: ROLE.get(line.speaker), text: line.text })),
  }));
  const data = JSON.stringify(shown).replace(LT, LT_ESCAPED);
  return template.replace(PLACEHOLDER, () => data);
}
