import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { timesIn } from './clock-times.ts';
import { checkReply, Violation, type ReplyRules } from './validate.ts';

// H-256: contact data, weekday with a time, the owner's own preparation text. Fictitious data.

const WRITTEN = JSON.stringify({
  pix: 'CNPJ 12.345.678/0001-90',
  phone: '(11) 98765-4321',
  site: 'https://www.clinicabento.com.br/unidades',
  email: 'contato@clinicabento.com.br',
});
const rules = (overrides: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['08:00', '15:00', '18:00'],
  written: WRITTEN,
  now: 'segunda-feira, 04/01/2027, 09:00',
  facts: { cents: [], times: ['15:00'], slots: ['08/01 15:00'], actions: [], links: [] },
  ...overrides,
});
const blocked = (text: string, overrides?: Partial<ReplyRules>) =>
  checkReply(text, rules(overrides)).blocking;

describe('contact data (H-256)', () => {
  it.each([
    'Nossa chave Pix é 11 91234-5678.',
    'O Pix é o CPF 123.456.789-09.',
    'Veja em www.clinicabentto.com.br.',
    'Pode escrever para bento@gmail.com',
    'A chave é 123e4567-e89b-12d3-a456-426614174000',
  ])('refuses what nothing in the turn holds: %s', (text) => {
    expect(blocked(text)).toEqual([Violation.unknownContact]);
  });

  it.each([
    'O Pix é o CNPJ 12345678000190.',
    'Nosso telefone é +55 11 98765-4321.',
    'O site é clinicabento.com.br, e o e-mail é contato@clinicabento.com.br.',
    'Tenho dia 08/01/2027 às 15h. Pode ser?',
  ])('accepts what the owner wrote, however it is formatted: %s', (text) => {
    expect(blocked(text)).toEqual([]);
  });
});

describe('weekday with a time (H-256, only logged)', () => {
  const advisory = (text: string) => checkReply(text, rules()).advisory;
  it('notices a time offered only on another weekday', () => {
    expect(advisory('Tenho quinta às 15h.')).toEqual([Violation.wrongWeekday]);
    expect(advisory('Tenho sexta às 15h.')).toEqual([]);
    expect(advisory('Atendemos quinta das 8h às 15h.')).toEqual([]);
  });
});

describe('the owner preparation text (H-256)', () => {
  const ownerCare = '{"preparation":"Evite atividade física intensa no dia."}';
  it('repeats it, and still refuses advice nobody wrote', () => {
    expect(blocked('Evite atividade física intensa no dia.', { ownerCare })).toEqual([]);
    expect(blocked('Evite atividade física intensa no dia.')).toEqual([Violation.clinicalConduct]);
    expect(blocked('Evite atividade física e tome dipirona.', { ownerCare })).toEqual([
      Violation.clinicalConduct,
    ]);
  });
});

it('reads "12 hs" as a time', () => {
  expect(timesIn('Pode ser às 12 hs?')).toEqual(['12:00']);
});
