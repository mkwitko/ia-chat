import { describe, expect, it } from 'vitest';
import { chunkMaterial, looksLikePatientData, normalizeMaterial, searchTerms } from './material.ts';

describe('material chunks', () => {
  it('folds spaces and keeps paragraphs', () => {
    expect(normalizeMaterial('  Olá   mundo \r\n\n\n Segundo\tparágrafo ')).toBe(
      'Olá mundo\n\nSegundo parágrafo',
    );
  });

  it('packs paragraphs up to the limit and never exceeds it', () => {
    const text = ['a'.repeat(40), 'b'.repeat(40), 'c'.repeat(40)].join('\n\n');
    const chunks = chunkMaterial(text, 90);
    expect(chunks).toEqual([`${'a'.repeat(40)}\n\n${'b'.repeat(40)}`, 'c'.repeat(40)]);
  });

  it('cuts a long paragraph at sentence ends and a long sentence hard', () => {
    const chunks = chunkMaterial(`${'x'.repeat(30)}. ${'y'.repeat(30)}. ${'z'.repeat(70)}`, 50);
    expect(chunks.every((chunk) => chunk.length <= 50)).toBe(true);
    expect(chunks.join(' ').replaceAll(/\s/g, '')).toContain('z'.repeat(50));
  });
});

describe('patient data check', () => {
  it('passes a clinic FAQ with its phone', () => {
    const faq = 'Atendemos de segunda a sexta. WhatsApp (51) 99999-1234. Estacionamento na rua.';
    expect(looksLikePatientData(faq)).toBe(false);
  });

  it('rejects a CPF and a list of many phones', () => {
    expect(looksLikePatientData('Maria, CPF 123.456.789-00')).toBe(true);
    expect(looksLikePatientData('cpf: 12345678900')).toBe(true);
    const list = Array.from(
      { length: 6 },
      (_, i) => `Paciente ${String(i)}: (51) 9888${String(i)}-000${String(i)}`,
    );
    expect(looksLikePatientData(list.join('\n'))).toBe(true);
  });
});

describe('search terms', () => {
  it('keeps words only, so nothing typed changes the query syntax', () => {
    expect(searchTerms("Tem estacionamento? & !(drop) | x:* 'a'")).toBe(
      'tem | estacionamento | drop',
    );
    expect(searchTerms('oi')).toBe('');
  });
});
