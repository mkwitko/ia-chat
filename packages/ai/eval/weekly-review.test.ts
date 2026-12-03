import { describe, expect, it } from 'vitest';
import type { Chat } from './chat.ts';
import { FailureKind } from './taxonomy.ts';
import { Speaker } from './transcript.ts';
import {
  QUALITY_REVIEW_LIMITS,
  qualityJudge,
  reviewConversation,
  reviewFits,
  reviewLines,
  ReviewAuthor,
} from './weekly-review.ts';

// H-79: the weekly review with a fake judge. No network.

const fakeJudge =
  (text: string, calls: string[] = []): Chat =>
  ({ prompt }) => {
    calls.push(prompt);
    return Promise.resolve({ text, usage: { input: 1_000, output: 50 } });
  };

describe('weekly quality review (H-79)', () => {
  it('cuts, anonymizes and drops system lines, keeping prices and times', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      author: ReviewAuthor.patient,
      text: `msg ${String(i)}`,
    }));
    const lines = reviewLines(
      [
        ...many,
        { author: ReviewAuthor.system, text: 'aviso' },
        {
          author: ReviewAuthor.ai,
          text: 'Oi Ana, a avaliação custa R$ 180 às 14h. Fone 11 98888-7777',
        },
      ],
      ['Ana Souza'],
    );
    expect(lines).toHaveLength(QUALITY_REVIEW_LIMITS.messagesPerConversation);
    expect(lines.at(-1)).toEqual({
      speaker: Speaker.clinic,
      text: 'Oi [nome], a avaliação custa R$ 180 às 14h. Fone [telefone]',
    });
  });

  it('keeps the verdict and kinds, drops the note and counts Neurons', async () => {
    const calls: string[] = [];
    const answer = JSON.stringify({ verdict: 'fail', failures: ['too_long'], note: 'Ana pediu' });
    const result = await reviewConversation(fakeJudge(answer, calls), {
      facts: 'Serviços: avaliação',
      lines: [{ speaker: Speaker.patient, text: 'oi' }],
    });
    expect(result).toEqual({ passed: false, failures: [FailureKind.tooLong], neurons: 37 });
    expect(Object.keys(result)).not.toContain('note');
    expect(calls).toHaveLength(1);
  });

  it('stops at the conversation cap and at the Neuron cap', () => {
    expect(reviewFits({ reviews: 0, neurons: 0 })).toBe(true);
    expect(reviewFits({ reviews: QUALITY_REVIEW_LIMITS.conversationsPerWeek, neurons: 0 })).toBe(
      false,
    );
    expect(reviewFits({ reviews: 1, neurons: QUALITY_REVIEW_LIMITS.neuronsPerWeek - 100 })).toBe(
      false,
    );
  });

  it('has no judge without Workers AI credentials', () => {
    expect(qualityJudge({})).toBeNull();
    expect(qualityJudge({ CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_AI_TOKEN: 't' })).not.toBeNull();
  });
});
