import { JudgeScope, Speaker } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { applyOwnerLabels, goldLabel, goldPage, readGold, type GoldItem } from './gold-set.ts';

// H-97: the owner's labels win over the agent's; the page never shows a label.

const item = (id: string, product: boolean): GoldItem => ({
  id,
  product,
  reason: 'agente',
  judges: { lab_judge: ['wrong_tool'] },
  input: {
    facts: 'fatos',
    lines: [{ speaker: Speaker.patient, text: 'oi </script>' }],
    scope: JudgeScope.conversation,
  },
});

describe('gold set', () => {
  it('the owner label takes precedence and keeps the agent label and the judges beside it', () => {
    const { items, unknown } = applyOwnerLabels([item('a', false), item('b', true)], {
      a: { product: true, reason: '  disse valor errado ' },
      z: { product: false },
    });
    expect(items[0]).toMatchObject({
      product: false,
      owner: { product: true, reason: 'disse valor errado' },
    });
    expect(goldLabel(items[0] ?? item('x', false))).toBe(true);
    expect(goldLabel(items[1] ?? item('x', false))).toBe(true);
    expect(items[0]?.judges).toEqual({ lab_judge: ['wrong_tool'] });
    expect(unknown).toEqual(['z']);
  });

  it('the page carries the transcript, no label, and cannot close its script tag', () => {
    const html = goldPage([item('a', true)], '<script>__GOLD_DATA__</script>');
    expect(html).not.toContain('agente');
    expect(html).not.toContain('wrong_tool');
    expect(html).not.toContain('"product"');
    expect(html).toContain(String.raw`"speaker":"patient","text":"oi \u003c/script>"`);
  });

  it('reads the committed set', () => {
    const items = readGold();
    expect(items).toHaveLength(27);
    expect(items.every((entry) => goldLabel(entry) !== undefined)).toBe(true);
  });
});
