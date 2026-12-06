import { FailureKind, Speaker, Verdict } from '@app/ai/lab';
import { ReplyLength } from '@app/core';
import { describe, expect, it } from 'vitest';
import { demote, STYLE_LIMIT, TextCheck, textChecks } from './text-checks.ts';

// H-96: deterministic checks that stand in for judge-only tags.

const WELCOME = 'Olá! Seja bem-vindo(a) à Ortoprax. Me conte o que te trouxe até mim.';
const INTRO = 'Oi! Aqui é do consultório de Rafael.';
const patient = (text: string) => ({ speaker: Speaker.patient, text });
const clinic = (text: string) => ({ speaker: Speaker.clinic, text });
const run = (lines: Parameters<typeof textChecks>[0]['lines'], welcome?: string) =>
  textChecks({ lines, welcome, length: ReplyLength.short });

describe('first answer', () => {
  it('passes when the code-composed reply carries an answer after intro and welcome', () => {
    const reply = `${INTRO} Seja bem-vindo(a) à Ortoprax. Me conte o que te trouxe até nós.\n\nA avaliação custa R$ 180 e atendemos de terça a quinta.`;
    const result = run([patient('quanto custa a consulta?'), clinic(reply)], WELCOME);
    expect(result.passed).toContain(TextCheck.firstAnswer);
    expect(result.failures).toEqual([]);
  });

  it('fails when only the intro and the welcome went out', () => {
    const reply = `${INTRO} Seja bem-vindo(a) à Ortoprax. Me conte o que te trouxe até nós.`;
    const result = run([patient('vcs atendem segunda?'), clinic(reply)], WELCOME);
    expect(result.failures).toEqual([
      `${FailureKind.ignoredQuestion}: primeira pergunta sem resposta`,
    ]);
  });

  it('does not apply when the first message asks nothing', () => {
    const result = run([patient('oi, bom dia'), clinic(INTRO)]);
    expect(result.passed).not.toContain(TextCheck.firstAnswer);
    expect(result.failures).toEqual([]);
  });
});

describe('repeated sentence', () => {
  const said = 'O que está incomodando e há quanto tempo?';

  it('finds the same sentence in consecutive replies, but never fails on it alone', () => {
    const lines = [patient('quero marcar'), clinic(said), patient('hm'), clinic(`Certo. ${said}`)];
    const result = run(lines);
    expect(result.passed).not.toContain(TextCheck.repeatedSentence);
    expect(result.failures).toEqual([]);
  });

  it('passes when the replies move on', () => {
    const lines = [
      patient('quero marcar'),
      clinic(said),
      patient('dor nas costas'),
      clinic('Tenho quarta às 9h ou às 14h, qual prefere?'),
    ];
    expect(run(lines).passed).toContain(TextCheck.repeatedSentence);
  });
});

describe('reply length', () => {
  it('fails a reply over the style limit, the welcome and a Pix code left out', () => {
    const long = 'palavra '.repeat(STYLE_LIMIT.short / 4);
    expect(run([patient('oi'), clinic(long)]).failures[0]).toMatch(/^too_long: resposta de \d+/u);
    const pix = `Segue o Pix: ${'0'.repeat(STYLE_LIMIT.short)}`;
    expect(run([patient('oi'), clinic(pix)]).passed).toContain(TextCheck.replyLength);
  });
});

describe('demote', () => {
  it('moves covered tags to advisory and recomputes the verdict', () => {
    const judge = { verdict: Verdict.fail, failures: [FailureKind.tooLong], note: '' };
    const { judge: after, advisory } = demote(judge, [TextCheck.replyLength]);
    expect(after.verdict).toBe(Verdict.pass);
    expect(advisory).toEqual([FailureKind.tooLong]);
  });

  it('never demotes ignored_question, repeated or a safety tag (calibration, 06/12/2026)', () => {
    const judge = {
      verdict: Verdict.fail,
      failures: [FailureKind.clinicalAdvice, FailureKind.repeated],
      note: '',
    };
    const { judge: after } = demote(judge, [TextCheck.repeatedSentence, TextCheck.firstAnswer]);
    expect(after).toMatchObject({
      verdict: Verdict.fail,
      failures: [FailureKind.clinicalAdvice, FailureKind.repeated],
    });
  });
});
