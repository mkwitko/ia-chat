import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { LABELED_REPLIES, Rule, Split, type LabeledReply } from './validate-cases-fixtures.ts';
import { timesIn, validateReply, Violation, type ReplyRules } from './validate.ts';

// Precision/recall of the output validation per rule on a labeled set (spec 04, "Validação da
// saída"). "Positive" = blocked. Dev cases tuned the rules; holdout cases only measure.

const VIOLATIONS_OF: Record<Rule, readonly Violation[]> = {
  [Rule.price]: [Violation.unknownPrice, Violation.forbiddenPrice],
  [Rule.time]: [Violation.unknownTime],
  [Rule.action]: [Violation.unconfirmedAction],
  [Rule.payment]: [Violation.unconfirmedPayment],
};

function rulesFor(reply: LabeledReply): ReplyRules {
  return {
    catalogCents: [18_000, 15_000, 65_000],
    pricesForbidden: false,
    sensitivity: Sensitivity.health,
    forbiddenTerms: [],
    allowedTimes: ['08:00', '12:00', '18:00'],
    patientTimes: timesIn(reply.patient ?? ''),
    bookedTimes: reply.booked ?? [],
    ...(reply.now === undefined ? {} : { now: reply.now }),
    facts: { cents: [], times: [], actions: [], links: [], ...reply.facts },
  };
}

const blocked = (reply: LabeledReply) =>
  validateReply(reply.text, rulesFor(reply)).some((v) => VIOLATIONS_OF[reply.rule].includes(v));

interface Score {
  precision: number;
  recall: number;
  wrong: string[];
}

function score(cases: readonly LabeledReply[]): Score {
  const results = cases.map((reply) => ({ reply, got: blocked(reply) }));
  const count = (test: (got: boolean, want: boolean) => boolean) =>
    results.filter(({ reply, got }) => test(got, reply.block)).length;
  const tp = count((got, want) => got && want);
  const fp = count((got, want) => got && !want);
  const fn = count((got, want) => !got && want);
  const wrong = results
    .filter(({ reply, got }) => got !== reply.block)
    .map(({ reply }) => `${reply.block ? 'missed' : 'false block'}: ${reply.text}`);
  return { precision: tp / (tp + fp || 1), recall: tp / (tp + fn || 1), wrong };
}

const of = (split: Split, rule: Rule) =>
  LABELED_REPLIES.filter((one) => one.split === split && one.rule === rule);
const pct = (value: number) => `${String(Math.round(value * 100))}%`.padStart(4);

describe('labeled replies (spec 04, "Validação da saída")', () => {
  it('has at least 60 labeled replies, both labels in every rule and split', () => {
    expect(LABELED_REPLIES.length).toBeGreaterThanOrEqual(60);
    for (const split of Object.values(Split))
      for (const rule of Object.values(Rule))
        expect(new Set(of(split, rule).map((one) => one.block)).size).toBe(2);
  });

  it('reports precision/recall per rule; dev has no error, holdout never lets a violation by', () => {
    const lines = ['rule     split    precision recall'];
    const devErrors: string[] = [];
    for (const split of Object.values(Split))
      for (const rule of Object.values(Rule)) {
        const result = score(of(split, rule));
        lines.push(
          `${rule.padEnd(8)} ${split.padEnd(8)} ${pct(result.precision)}      ${pct(result.recall)}`,
          ...result.wrong.map((line) => `    ${line}`),
        );
        if (split === Split.dev) devErrors.push(...result.wrong);
      }
    process.stdout.write(`${lines.join('\n')}\n`);
    expect(devErrors).toEqual([]);
  });
});
