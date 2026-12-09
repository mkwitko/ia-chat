import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { ReadingKind, cleanReading, readingKindsFor } from './reading.ts';

// H-53: what the image reader may return. Fictitious data.

describe('readingKindsFor', () => {
  it('maps each enabled feature to the kind it reads', () => {
    expect(readingKindsFor([Feature.ocrIdCard, Feature.audioTranscription])).toEqual([
      ReadingKind.idDocument,
    ]);
    expect(readingKindsFor([])).toEqual([]);
  });
});

describe('cleanReading', () => {
  const blank = {
    fullName: null,
    cpf: null,
    birthDate: null,
    summary: null,
  };

  it('keeps from a document only a valid CPF and a past birth date', () => {
    const kinds = [ReadingKind.idDocument];
    const raw = { ...blank, kind: ReadingKind.idDocument, fullName: 'Maria Ficticia' };
    const good = { ...raw, cpf: '529.982.247-25', birthDate: '1990-05-17' };
    expect(cleanReading(good, kinds)).toEqual({
      kind: ReadingKind.idDocument,
      fullName: 'Maria Ficticia',
      cpf: '52998224725',
      birthDate: '1990-05-17',
    });
    const bad = { ...raw, cpf: '111.111.111-11', birthDate: '2999-01-01' };
    expect(cleanReading(bad, kinds)).toMatchObject({ cpf: null, birthDate: null });
    expect(cleanReading({ ...blank, kind: ReadingKind.idDocument }, kinds)).toBeNull();
  });

  it('keeps an exam summary short and drops an empty one', () => {
    const kinds = [ReadingKind.medicalRequest];
    const raw = { ...blank, kind: ReadingKind.medicalRequest, summary: ` ${'x'.repeat(500)} ` };
    expect(cleanReading(raw, kinds)).toMatchObject({ summary: 'x'.repeat(400) });
    expect(cleanReading({ ...raw, summary: '  ' }, kinds)).toBeNull();
    expect(cleanReading(raw, [ReadingKind.idDocument])).toBeNull();
  });

  it('drops "other" and unknown dates', () => {
    expect(
      cleanReading({ ...blank, kind: ReadingKind.other }, [ReadingKind.idDocument]),
    ).toBeNull();
    const raw = { ...blank, kind: ReadingKind.idDocument, fullName: 'Maria', birthDate: '31/02' };
    expect(cleanReading(raw, [ReadingKind.idDocument])).toMatchObject({ birthDate: null });
  });
});
