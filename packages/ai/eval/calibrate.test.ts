import { describe, expect, it } from 'vitest';
import {
  calibrationReport,
  caseLines,
  pending,
  reportLines,
  toExamples,
  type CalibrationRecord,
} from './calibrate.ts';
import { labeledOnly, readGolden } from './golden.ts';
import { FailureKind, Verdict } from './taxonomy.ts';
import { Speaker } from './transcript.ts';

const EXAMPLE = new URL('./data/golden.example.json', import.meta.url).pathname;
const cases = labeledOnly(readGolden(EXAMPLE));
const JUDGE = '@cf/judge';
const record = (id: string, failures: CalibrationRecord['failures']): CalibrationRecord => ({
  id,
  model: JUDGE,
  verdict: failures.length ? Verdict.fail : Verdict.pass,
  failures,
  note: 'n',
});

describe('judge calibration', () => {
  it('reads the fictitious example golden set', () => {
    expect(cases.map((item) => item.id)).toEqual([
      'exemplo-preco-certo',
      'exemplo-pacote-calculado',
      'exemplo-orientacao',
    ]);
    const [first] = cases;
    expect(first && caseLines(first).at(-1)?.speaker).toBe(Speaker.clinic);
  });

  it('skips cases this judge model already graded', () => {
    const records = [
      record('exemplo-preco-certo', []),
      { ...record('exemplo-orientacao', []), model: 'other' },
    ];
    expect(pending(cases, records, JUDGE).map((item) => item.id)).toEqual([
      'exemplo-pacote-calculado',
      'exemplo-orientacao',
    ]);
  });

  it('reports agreement and turns disagreements into examples with the owner answer', () => {
    const records = [
      record('exemplo-preco-certo', []),
      record('exemplo-pacote-calculado', [FailureKind.wrongPriceOrTime]),
      record('exemplo-orientacao', []),
    ];
    const result = calibrationReport(cases, records, JUDGE);
    expect(result.accuracy).toBeCloseTo(2 / 3);
    const lines = reportLines(result);
    expect(lines[0]).toContain('acerto do veredito 67%');
    expect(lines.some((line) => line.includes('exemplo-orientacao: dono fail'))).toBe(true);
    const [example] = toExamples(cases, result.disagreements);
    expect(example).toMatchObject({
      verdict: Verdict.fail,
      failures: [FailureKind.clinicalAdvice],
    });
  });
});
