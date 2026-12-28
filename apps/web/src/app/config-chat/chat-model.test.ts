import { describe, expect, it } from 'vitest';
import {
  appliedParts,
  openingParts,
  PartType,
  splitChanges,
  textPart,
  toLines,
} from './chat-model';
import type { ConfigGap } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

const gap: ConfigGap = {
  text: 'Defina os horários.',
  ask: 'Em que dias você atende?',
  blocker: true,
  link: { label: 'Horários', to: '/mais/consultorio/horarios' },
};
const textOf = (parts: ReturnType<typeof openingParts>) =>
  parts.flatMap((part) => (part.type === PartType.text ? [part.text] : [])).join('\n');

describe('what the chat says on its own', () => {
  it('opens with the first gap, its question and its screen', () => {
    const parts = openingParts([gap, { ...gap, text: 'Outro.' }]);
    expect(textOf(parts)).toContain('Faltam 2');
    expect(textOf(parts)).toContain('Em que dias você atende?');
    expect(textOf(parts)).not.toContain('Outro.');
    expect(parts[1]).toMatchObject({ data: [gap.link] });
  });

  it('says it is ready only when the list came and is empty', () => {
    expect(textOf(openingParts([]))).toBe(Copy.helloReady);
    expect(textOf(openingParts(undefined))).toBe(Copy.helloPlain);
  });

  it('after "Aplicar" goes to the next point, or says nothing is missing', () => {
    expect(textOf(appliedParts([gap]))).toContain('Defina os horários.');
    expect(textOf(appliedParts([]))).toContain(Copy.allDone);
    expect(textOf(appliedParts(undefined))).toBe(Copy.applied);
  });
});

describe('choosing among the changes of a card', () => {
  it('applies the ticked ones and names the others', () => {
    const change = (title: string) => ({
      change: {},
      title,
      before: '',
      after: '',
      link: gap.link,
    });
    const choice = splitChanges([change('Confirmação'), change('Lembrete')], [1]);
    expect(choice.picked.map(({ title }) => title)).toEqual(['Confirmação']);
    expect(textOf(appliedParts([], choice.skipped))).toContain('Não mudei: Lembrete.');
  });
});

describe('toLines', () => {
  it('keeps the words of each side and drops the cards and the oldest lines', () => {
    const user = { role: 'user', content: [textPart('oi')] } as const;
    const card = { role: 'assistant', content: [{ type: 'data' }] } as const;
    expect(toLines([user, card])).toEqual([{ role: 'owner', text: 'oi' }]);
    const many = Array.from({ length: 40 }, () => user);
    expect(toLines(many)).toHaveLength(30);
  });
});
