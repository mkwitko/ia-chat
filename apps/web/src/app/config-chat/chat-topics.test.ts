import { describe, expect, it } from 'vitest';
import { TOPIC_ICONS } from '../screens/topic-icons';
import { CHAT_TOPICS, hintAfter, promptLabel, SCREEN_PROMPT } from './chat-topics';

const MAX_LENGTH = 1_000;

describe('what the chat offers (H-285)', () => {
  it('no sentence twice, and every one fits the field', () => {
    const prompts = CHAT_TOPICS.flatMap((topic) => topic.prompts);
    expect(new Set(prompts).size).toBe(prompts.length);
    expect(prompts.every((prompt) => prompt.length < MAX_LENGTH)).toBe(true);
  });

  it('an unfinished sentence says so', () => {
    expect(promptLabel('Sexta eu paro às ')).toBe('Sexta eu paro às…');
    expect(promptLabel('Novo pacote: ')).toBe('Novo pacote…');
    expect(promptLabel('Quero respostas mais curtas')).toBe('Quero respostas mais curtas');
  });

  it('screens only the owner settles by hand have no shortcut', () => {
    expect(Object.keys(TOPIC_ICONS)).toContain('/mais/conta/assinatura');
    expect(SCREEN_PROMPT['/mais/conta/assinatura']).toBeUndefined();
  });

  it('after a change, the hint of the first kind that has one', () => {
    expect(hintAfter(['setting', 'client_mark'])).toContain('lembrete diferente');
    expect(hintAfter(['setting', undefined])).toBeUndefined();
  });
});
