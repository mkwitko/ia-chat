import * as z from 'zod';
import { goldLabel, LabelVerdict, Split, type GoldItem } from '../gold-set.ts';

// FID-05 (H-136, H-147): offline, the agreement of the judge verdicts already recorded in the gold
// sets (each item keeps the lab judge's tags of its batch) with the label, owner's first. The
// holdout is aggregate only. The rubric counts as validated once the owner labelled ≥ 30 holdout
// items, ≥ 10 of them failures, and the judge catches ≥ 90% of the failures and confirms ≥ 90% of
// the approvals (H-260); until then the claims gate is "não medido".

export const HOLDOUT_GATE_LABELS = 30;
/** H-260: with 3 failures among 37 labels, a judge that approves everything agrees on 92%. */
export const HOLDOUT_GATE_FAILS = 10;
const AGREEMENT_MIN = 0.9;
const PERCENT = 100;
const savedSchema = z.object({ judges: z.object({ lab_judge: z.array(z.string()) }) });

export interface AgreementRow {
  split: Split;
  judged: number;
  agreed: number;
  borderline: number;
  owner: number;
  /** Labelled as failures, and how many of them the judge caught. */
  fails: number;
  caught: number;
}

/** The recorded judge's verdict: fail when it tagged anything; undefined when none recorded. */
function savedVerdict(item: GoldItem): LabelVerdict | undefined {
  const saved = savedSchema.safeParse(item).data;
  if (!saved) return undefined;
  return saved.judges.lab_judge.length ? LabelVerdict.fail : LabelVerdict.pass;
}

function rowOf(split: Split, items: readonly GoldItem[]): AgreementRow {
  const { borderline, fail } = LabelVerdict;
  const pairs = items.map((item) => ({ label: goldLabel(item), judged: savedVerdict(item) }));
  const settled = pairs.filter(({ label, judged }) => label && judged && label !== borderline);
  const fails = settled.filter(({ label }) => label === fail);
  const agreed = ({ label, judged }: (typeof pairs)[number]) => label === judged;
  return {
    split,
    judged: settled.length,
    agreed: settled.filter(agreed).length,
    borderline: pairs.filter(({ label }) => label === borderline).length,
    owner: items.filter(({ owner }) => owner && owner.verdict !== borderline).length,
    fails: fails.length,
    caught: fails.filter(agreed).length,
  };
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
  const approvals = row.judged - row.fails;
  return (
    row.owner >= HOLDOUT_GATE_LABELS &&
    row.fails >= HOLDOUT_GATE_FAILS &&
    row.caught >= AGREEMENT_MIN * row.fails &&
    row.agreed - row.caught >= AGREEMENT_MIN * approvals
  );
}

export const agreementLine = (row: AgreementRow): string =>
  `  ${row.split}: ${String(row.agreed)}/${String(row.judged)}` +
  (row.judged ? ` (${String(Math.round((row.agreed / row.judged) * PERCENT))}%)` : '') +
  `, falhas pegas ${String(row.caught)}/${String(row.fails)}` +
  `, rótulos do dono ${String(row.owner)}, limítrofes ${String(row.borderline)}`;
