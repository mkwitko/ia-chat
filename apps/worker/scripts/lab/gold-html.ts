import { DIMENSION_TEXT, Speaker, Verdict } from '@app/ai/lab';
import * as z from 'zod';
import { goldLabel, LabelVerdict, Split, type GoldItem } from './gold-set.ts';

// H-97: the owner's labelling page (gold/page.html) with the judge's input of each item.
// H-138 (FID-01): the labelling sheet is the same page holding only dev and regression items
// where the saved judge verdict disagrees with the label, or the label is borderline, and the
// owner has not decided yet. Neither page carries the agent's label nor the judge's output.

const tagsSchema = z.array(z.string()).default([]);
/** `gold.ts --verdicts` output: {id: {verdict?, failures, jev, note}} (verdict since H-136). */
export const savedVerdictsSchema = z.record(
  z.string(),
  z.looseObject({ verdict: z.enum(Verdict).optional(), failures: tagsSchema, jev: tagsSchema }),
);
export type SavedVerdicts = z.input<typeof savedVerdictsSchema>;
type SavedVerdict = NonNullable<SavedVerdicts[string]>;

const judgeVerdict = (saved: SavedVerdict): LabelVerdict => {
  if (saved.verdict) return saved.verdict;
  const tags = (saved.failures ?? []).length + (saved.jev ?? []).length;
  return tags ? LabelVerdict.fail : LabelVerdict.pass;
};

/** The judge's tags kept with each item from its batch run (`judges`), as saved verdicts. */
const judgesSchema = z.looseObject({ lab_judge: tagsSchema, jev: tagsSchema });
export function storedVerdicts(items: readonly GoldItem[]): SavedVerdicts {
  const entries = items.flatMap((item) => {
    const judges = judgesSchema.safeParse(item.judges);
    if (!judges.success) return [];
    const { lab_judge: failures, jev } = judges.data;
    const verdict = failures.length + jev.length ? Verdict.fail : Verdict.pass;
    return [[item.id, { verdict, failures, jev }] as const];
  });
  return Object.fromEntries(entries);
}

/** H-137: the protected set never reaches the sheet; an item without a split counts as dev. */
const SHEET_SPLITS: ReadonlySet<Split> = new Set([Split.dev, Split.regression]);
const undecided = (item: GoldItem): boolean =>
  item.owner === undefined || item.owner.verdict === LabelVerdict.borderline;

/** H-138: dev and regression only; borderline labels and judge disagreements. */
export function sheetItems(items: readonly GoldItem[], verdicts: SavedVerdicts): GoldItem[] {
  return items.filter((item) => {
    if (!SHEET_SPLITS.has(item.split ?? Split.dev) || !undecided(item)) return false;
    const label = goldLabel(item);
    if (label === LabelVerdict.borderline) return true;
    const saved = verdicts[item.id];
    return label !== undefined && saved !== undefined && judgeVerdict(saved) !== label;
  });
}

const PLACEHOLDER = '__GOLD_DATA__';
/** Inside <script>, "<" could close the tag: JSON allows it escaped. */
const LT = /</gu;
const LT_ESCAPED = String.raw`<`;

/** The page styles by role key (patient, clinic, tool), not by the speaker's label. */
const ROLE = new Map(Object.entries(Speaker).map(([key, label]) => [label, key]));

/** The page with the items' judge input and the dimensions to label; no label goes in. */
export function goldPage(items: readonly GoldItem[], template: string): string {
  const shown = items.map(({ id, input }) => ({
    id,
    facts: input.facts,
    lines: input.lines.map((line) => ({ speaker: ROLE.get(line.speaker), text: line.text })),
  }));
  const data = JSON.stringify({ dimensions: DIMENSION_TEXT, items: shown }).replace(LT, LT_ESCAPED);
  return template.replace(PLACEHOLDER, () => data);
}
