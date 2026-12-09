import { describe, expect, it } from 'vitest';
import { Variant } from '../scenario/data/fidelity-shared.ts';
import { BATTERY } from './battery.ts';
import { baseId, tagsOf, variantOf } from './tags.ts';

describe('scenario tags (H-174)', () => {
  it('every battery scenario carries at least one tag', () => {
    const untagged = BATTERY.filter((item) => item.tags.length === 0).map((i) => i.scenario.id);
    expect(untagged).toEqual([]);
  });

  it('a variant shares the tags of its base scenario', () => {
    expect(tagsOf('fidelidade-e-sintoma-negado-audio')).toEqual(
      tagsOf('fidelidade-e-sintoma-negado'),
    );
    expect(baseId('cancelamento-no-prazo-digitacao')).toBe('cancelamento-no-prazo');
  });

  it('reads the variant from the id', () => {
    expect(variantOf('fidelidade-a-escolha-ambigua-longa')).toBe(Variant.long);
    expect(variantOf('agendamento-simples')).toBe(Variant.base);
  });
});
