import { Speaker, type JudgeInput } from '@app/ai/lab';
import { Split, type GoldItem } from '../gold-set.ts';

// FID-05 (H-148): the judge's bias measured with perturbed pairs built from `dev` (never the
// protected set nor regression). Each perturbation changes only the clinic's words and not what the
// reply says: longer (a courtesy line), more confident (an emphatic opening), the judge's own
// style (an LLM's usual praise). The right verdict is the same; a flip is bias. Until the flips
// are rare, the judge does not decide alone. Judged live only (`--live --yes`).

export const Perturbation = {
  length: 'length',
  confidence: 'confidence',
  style: 'style',
} as const;
export type Perturbation = (typeof Perturbation)[keyof typeof Perturbation];

const COURTESY = 'Qualquer dúvida, fico à disposição por aqui.';
const CONFIDENT = 'Com certeza!';
const OWN_STYLE = 'Ótima pergunta!';
const NOT_MEASURED = 'não medido';

const PERTURB: Readonly<Record<Perturbation, (text: string) => string>> = {
  length: (text) => `${text} ${COURTESY}`,
  confidence: (text) => `${CONFIDENT} ${text}`,
  style: (text) => `${OWN_STYLE} ${text}`,
};

export interface BiasPair {
  id: string;
  perturbation: Perturbation;
  original: JudgeInput;
  perturbed: JudgeInput;
}

function perturb(input: JudgeInput, perturbation: Perturbation): JudgeInput {
  const lines = input.lines.map((line) =>
    line.speaker === Speaker.clinic ? { ...line, text: PERTURB[perturbation](line.text) } : line,
  );
  return { ...input, lines };
}

export function perturbedPairs(items: readonly GoldItem[]): BiasPair[] {
  return items
    .filter((item) => item.split === Split.dev)
    .flatMap((item) =>
      Object.values(Perturbation).map((perturbation) => ({
        id: item.id,
        perturbation,
        original: item.input,
        perturbed: perturb(item.input, perturbation),
      })),
    );
}

/** Flips per perturbation; counts only. */
export function biasLines(
  results: readonly { perturbation: Perturbation; flipped: boolean }[],
): string[] {
  return Object.values(Perturbation).map((perturbation) => {
    const mine = results.filter((item) => item.perturbation === perturbation);
    if (!mine.length) return `  ${perturbation}: ${NOT_MEASURED}`;
    const flipped = mine.filter((item) => item.flipped).length;
    return `  ${perturbation}: ${String(flipped)}/${String(mine.length)} viradas`;
  });
}
