import { Sensitivity } from '@app/core';
import { describe, expect, it } from 'vitest';
import { LABELED_REPLIES } from './validate-cases-fixtures.ts';
import { checkReply, timesIn, validateReply, Violation, type ReplyRules } from './validate.ts';
import { ADVISORY } from './violations.ts';

// FID-04 (H-144): the claim-based validation gives the same violations as before. The snapshot
// was written by the validation before claims existed; the table names each category.

const NO_FACTS = { cents: [], times: [], actions: [], links: [] };
const rules = (over: Partial<ReplyRules> = {}): ReplyRules => ({
  catalogCents: [18_000],
  pricesForbidden: false,
  sensitivity: Sensitivity.health,
  forbiddenTerms: [],
  allowedTimes: ['09:00'],
  facts: NO_FACTS,
  ...over,
});

const PAID = { ...NO_FACTS, actions: ['paid' as const] };
const WAITING = { ...NO_FACTS, depositWaiting: true, waitingTimes: ['*'] };
const BOOKED = { ...NO_FACTS, actions: ['booked' as const] };
const LINK = 'https://app.exemplo.com/agendar#abc.def';

export const BEFORE_AFTER: { text: string; over?: Partial<ReplyRules>; before: Violation[] }[] = [
  { text: 'A avaliação custa R$ 180,00.', before: [] },
  { text: 'A avaliação custa R$ 170,00.', before: [Violation.unknownPrice] },
  {
    text: 'Custa R$ 180,00.',
    over: { pricesForbidden: true },
    before: [Violation.forbiddenPrice],
  },
  { text: 'Tenho 10% de desconto.', before: [Violation.unknownPrice] },
  { text: 'Pode ser às 9h.', before: [] },
  { text: 'Pode ser às 14h.', before: [Violation.unknownTime] },
  { text: 'Agendei para você.', before: [Violation.unconfirmedAction] },
  { text: 'Agendei para você.', over: { facts: BOOKED }, before: [] },
  { text: 'Recebemos seu Pix!', before: [Violation.unconfirmedPayment] },
  { text: 'Recebemos seu Pix!', over: { facts: PAID }, before: [] },
  {
    text: 'Recebemos seu Pix!',
    over: { facts: WAITING, patientText: 'o Pix caiu' },
    before: [Violation.unconfirmedPayment],
  },
  {
    text: 'Sua avaliação está confirmada.',
    over: { facts: WAITING },
    before: [Violation.unconfirmedAction, Violation.reservedNotConfirmed],
  },
  { text: `Agende por aqui: ${LINK}`, before: [Violation.unknownLink] },
  { text: `Agende por aqui: ${LINK}`, over: { facts: { ...NO_FACTS, links: [LINK] } }, before: [] },
  { text: 'Tenho horários amanhã.', before: [Violation.unbackedClaim] },
  { text: 'Anotei seu pedido.', before: [Violation.unbackedRecord] },
  {
    text: 'Posso te enviar o link de agendamento?',
    before: [Violation.unsentLink],
  },
  {
    text: 'O horário agendado da Carla é às 9h.',
    over: { patientText: 'oi' },
    before: [Violation.thirdParty],
  },
  {
    text: 'Com o Dr. Rafael você fica em boas mãos.',
    over: { ownName: 'Dr. Rafael' },
    before: [Violation.thirdPerson],
  },
];

describe('before/after table (H-144)', () => {
  it.each(BEFORE_AFTER)('$text', ({ text, over, before }) => {
    expect(validateReply(text, rules(over))).toEqual(before);
    // Blocking comes from the claims, and equals what the ADVISORY filter left before.
    const report = checkReply(text, rules(over));
    expect(report.blocking).toEqual(before.filter((one) => !ADVISORY.has(one)));
    expect(report.advisory).toEqual(before.filter((one) => ADVISORY.has(one)));
  });
});

describe('labeled replies snapshot (H-144)', () => {
  it('gives every labeled reply the same full list of violations', () => {
    const results = LABELED_REPLIES.map((reply) =>
      validateReply(reply.text, {
        ...rules(),
        catalogCents: [18_000, 15_000, 65_000],
        allowedTimes: ['08:00', '12:00', '18:00'],
        patientTimes: timesIn(reply.patient ?? ''),
        bookedTimes: reply.booked ?? [],
        ...(reply.now === undefined ? {} : { now: reply.now }),
        facts: { ...NO_FACTS, ...reply.facts },
      }),
    );
    expect(results).toMatchSnapshot();
  });
});
