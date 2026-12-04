import type { Scored } from './answers.ts';
import { Act, Intent } from './labels.ts';
import {
  accuracy,
  brier,
  calibration,
  confusion,
  macroF1,
  percent,
  type ChoicePair,
  type Forecast,
} from './metrics.ts';
import { ShadowQuestion } from './questions.ts';
import { BINARY, binaryCounts, type Binary, type Thresholds } from './tune.ts';

// H-85 Jev shadow: the report, with ids and counts only (no message text).

const DIGITS = 3;
const THRESHOLD_DIGITS = 2;
type Choice = typeof ShadowQuestion.intent | typeof ShadowQuestion.act;
const CLASSES: Record<Choice, readonly string[]> = {
  [ShadowQuestion.intent]: Object.values(Intent),
  [ShadowQuestion.act]: Object.values(Act),
};

const choicePairs = (items: readonly Scored[], question: Choice): ChoicePair[] =>
  items.map(({ label, answer }) => ({
    label: label[question],
    predicted: answer[question]?.choice ?? null,
    confidence: answer[question]?.confidence ?? null,
  }));

function choiceLines(items: readonly Scored[], question: Choice): string[] {
  const pairs = choicePairs(items, question);
  const forecasts: Forecast[] = pairs.map((pair) => ({
    p: pair.confidence,
    outcome: pair.predicted === pair.label,
  }));
  const { ece } = calibration(forecasts);
  const matrix = confusion(pairs, CLASSES[question]);
  return [
    `${question}: acurácia ${percent(accuracy(pairs))}, macro-F1 ${macroF1(pairs).toFixed(DIGITS)}, Brier da confiança ${brier(forecasts).toFixed(DIGITS)}, ECE ${ece.toFixed(DIGITS)}`,
    `  confusão (linha = rótulo): ${Object.keys(Object.values(matrix)[0] ?? {}).join(' | ')}`,
    ...Object.entries(matrix).map(
      ([row, cells]) => `  ${row}: ${Object.values(cells).join(' | ')}`,
    ),
  ];
}

function binaryLines(items: readonly Scored[], question: Binary, threshold: number): string[] {
  const { tp, fp, fn, tn } = binaryCounts(items, question, threshold);
  const forecasts = items.map(({ label, answer }) => ({
    p: answer[question],
    outcome: label[question],
  }));
  const { ece } = calibration(forecasts);
  const missing = items.filter((item) => item.answer[question] === null).length;
  return [
    `${question} (limiar ${threshold.toFixed(THRESHOLD_DIGITS)} escolhido no dev): VP ${String(tp)} FP ${String(fp)} FN ${String(fn)} VN ${String(tn)}, sem resposta ${String(missing)}, Brier ${brier(forecasts).toFixed(DIGITS)}, ECE ${ece.toFixed(DIGITS)}`,
  ];
}

export function shadowLines(items: readonly Scored[], thresholds: Thresholds): string[] {
  if (!items.length) return ['Nenhuma resposta do Jev ainda.'];
  return [
    `${String(items.length)} mensagens rotuladas, modo sombra (sem efeito em produção).`,
    ...choiceLines(items, ShadowQuestion.intent),
    ...choiceLines(items, ShadowQuestion.act),
    ...BINARY.flatMap((question) => binaryLines(items, question, thresholds[question])),
  ];
}
