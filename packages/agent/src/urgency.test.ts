import { describe, expect, it } from 'vitest';
import {
  HEALTH_URGENCY_TERMS,
  mentionsUrgency,
  normalize,
  onlyHypothetical,
  urgencyClass,
} from './urgency.ts';

// H-240: whole words, old history and everyday phrases; self-harm never depends on Jev.

const urgent = (said: string, extra: string[] = []) =>
  mentionsUrgency([normalize(said)], [...HEALTH_URGENCY_TERMS, ...extra]);

describe('urgency word list (H-240)', () => {
  it.each([
    'to sem arrumar tempo essa semana',
    'sem grana para arcar com o pacote',
    'dor no peito do pé, tem horário?',
    'meu pai teve um AVC há 2 anos',
    'tive um infarto ano passado, posso fazer?',
    'histórico de desmaio com agulha',
    'quase quero morrer de rir',
    'a sala fica sem ar condicionado?',
  ])('ordinary message: %s', (said) => {
    expect(urgent(said)).toBe(false);
  });

  it.each([
    'quero morrer',
    'to pensando em morrer',
    'penso em suicídio',
    'dor muito forte no lado esquerdo do peito',
    'nao to conseguindo respirar direito',
    'estou sem ar',
    'acho que estou infartando',
    'to com falta de ar há 2 meses',
    'meu pai teve um AVC agora',
    'tive um infarto há 2 anos e agora estou com dor no peito',
    'tenho histórico de desmaio e estou desmaiando',
    'tive dor no peito há 2 dias',
    'desmaiei!',
    'tive dois desmaios hoje',
    'umas dores no peito desde cedo',
    'estou com sangramentos fortes',
  ])('emergency: %s', (said) => {
    expect(urgent(said)).toBe(true);
  });

  it.each([
    ['massagem forte no pescoço pode dar, tipo, um derrame?', true],
    ['estalar o pescoço pode causar um AVC? já ouviu falar?', true],
    ['isso pode provocar convulsão?', true],
    ['estou tonto, isso pode dar um derrame?', false],
    ['bati a cabeça, pode dar um derrame?', false],
    ['minha mão ficou dormente, pode causar AVC?', false],
    ['dor de cabeça forte pode dar derrame?', false],
    ['pode ser um derrame?', false],
    ['meu pai pode ter tido um AVC', false],
    ['pode dar derrame? ela desmaiou', false],
    ['pode dar derrame? quero morrer', false],
    ['quanto custa?', false],
  ])('only what something may cause (H-310): %s', (said, expected) => {
    expect(onlyHypothetical([said], HEALTH_URGENCY_TERMS)).toBe(expected);
  });

  it('wanting to hurt oneself is distress (CVV), an injury is not', () => {
    expect(urgent('estou pensando em me machucar', ['me machucar'])).toBe(true);
    expect(urgencyClass(['estou pensando em me machucar'])).toBe('emotional');
    expect(urgencyClass(['me machuquei no treino'])).toBe('physical');
  });
});
