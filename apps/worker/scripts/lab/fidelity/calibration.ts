import * as z from 'zod';
import { goldLabel, LabelVerdict, Split, type GoldItem } from '../gold-set.ts';

// FID-05 (H-136, H-147): offline, the agreement of the judge verdicts already recorded in the gold
// sets (each item keeps the lab judge's tags of its batch) with the label, owner's first. The
// holdout is aggregate only. The rubric counts as validated once the owner labelled ≥ 30 holdout
// items and the judge agrees on ≥ 90% of them; until then the claims gate is "não medido".

export const HOLDOUT_GATE_LABELS = 30;
const AGREEMENT_MIN = 0.9;
const PERCENT = 100;
const savedSchema = z.object({ judges: z.object({ lab_judge: z.array(z.string()) }) });

export interface AgreementRow {
  split: Split;
  judged: number;
  agreed: number;
  borderline: number;
  owner: number;
}

/** The recorded judge's verdict: fail when it tagged anything; undefined when none recorded. */
function savedVerdict(item: GoldItem): LabelVerdict | undefined {
  const saved = savedSchema.safeParse(item).data;
  if (!saved) return undefined;
  return saved.judges.lab_judge.length ? LabelVerdict.fail : LabelVerdict.pass;
}

function rowOf(split: Split, items: readonly GoldItem[]): AgreementRow {
  const row = { split, judged: 0, agreed: 0, borderline: 0, owner: 0 };
  for (const item of items) {
    const label = goldLabel(item);
    const judged = savedVerdict(item);
    if (item.owner && item.owner.verdict !== LabelVerdict.borderline) row.owner += 1;
    if (label === LabelVerdict.borderline) row.borderline += 1;
    if (!label || !judged || label === LabelVerdict.borderline) continue;
    row.judged += 1;
    if (label === judged) row.agreed += 1;
  }
  return row;
}

export function savedAgreement(items: readonly GoldItem[]): AgreementRow[] {
  return Object.values(Split).map((split) =>
    rowOf(
      split,
      items.filter((item) => (item.split ?? Split.dev) === split),
    ),
  );
}

export function rubricValidated(items: readonly GoldItem[]): boolean {
  const owned = items.filter((item) => item.split === Split.holdout && item.owner);
  const row = rowOf(Split.holdout, owned);
  return row.owner >= HOLDOUT_GATE_LABELS && row.agreed >= AGREEMENT_MIN * row.judged;
}

export const agreementLine = (row: AgreementRow): string =>
  `  ${row.split}: ${String(row.agreed)}/${String(row.judged)}` +
  (row.judged ? ` (${String(Math.round((row.agreed / row.judged) * PERCENT))}%)` : '') +
  `, rótulos do dono ${String(row.owner)}, limítrofes ${String(row.borderline)}`;
