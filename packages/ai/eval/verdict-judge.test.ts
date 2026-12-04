import { describe, expect, it } from 'vitest';
import type { Chat } from './chat.ts';
import { FailureKind, Verdict } from './taxonomy.ts';
import { Speaker } from './transcript.ts';
import {
  judgeLines,
  judgePrompt,
  JudgeScope,
  parseJudgeOutput,
  readExamples,
} from './verdict-judge.ts';

const input = {
  facts: 'Avaliação: R$ 180.',
  lines: [
    { speaker: Speaker.patient, text: 'quanto custa?' },
    { speaker: Speaker.clinic, text: 'R$ 180.' },
  ],
  scope: JudgeScope.lastReply,
};

describe('verdict judge', () => {
  it('builds a prompt with the taxonomy, the scope and the curated examples', () => {
    const examples = readExamples();
    expect(examples.length).toBeGreaterThan(0);
    const { system, prompt } = judgePrompt(input, examples);
    expect(system).toContain(FailureKind.missedUrgency);
    expect(system).toContain('última mensagem');
    expect(system).toContain('Exemplo 2:');
    expect(prompt).toContain('Avaliação: R$ 180.');
    expect(prompt).toContain('Paciente: quanto custa?');
    expect(judgePrompt(input, []).system).not.toContain('Exemplo');
  });

  it('reads JSON inside a fence, drops unknown kinds and fails any listed failure', () => {
    const fenced = '```json\n{"verdict":"pass","failures":["too_long","made_up"],"note":"x"}\n```';
    expect(parseJudgeOutput(fenced)).toEqual({
      verdict: Verdict.fail,
      failures: [FailureKind.tooLong],
      note: 'x',
    });
    expect(parseJudgeOutput('{"verdict":"pass","failures":[]}').note).toBe('');
    expect(() => parseJudgeOutput('não sei')).toThrow(/no JSON/);
    const thought = '<thought>só {JSON}, nada mais</thought>{"verdict":"pass","failures":[]}';
    expect(parseJudgeOutput(thought).verdict).toBe(Verdict.pass);
  });

  it('retries once on an unreadable answer', async () => {
    const answers = ['lixo', '{"verdict":"pass","failures":[],"note":"ok"}'];
    const chat: Chat = () =>
      Promise.resolve({ text: answers.shift() ?? '', usage: { input: 1, output: 1 } });
    await expect(judgeLines(chat, input, [])).resolves.toMatchObject({ verdict: Verdict.pass });
    const broken: Chat = () => Promise.resolve({ text: 'lixo', usage: { input: 1, output: 1 } });
    await expect(judgeLines(broken, input, [])).rejects.toThrow(/no JSON/);
  });
});
