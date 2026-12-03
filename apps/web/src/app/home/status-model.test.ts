import { describe, expect, it } from 'vitest';
import { isUrgent, StatusKind, topStatus, type StatusInputs } from './status-model';

const action = { label: 'Abrir', to: '/x' };
const payment = { title: 'Falta pagar o primeiro mês', body: 'Fatura do primeiro mês', action };
const base: StatusInputs = {
  problems: [],
  payment: null,
  tip: null,
};

describe('topStatus', () => {
  it('is calm when nothing is pending', () => {
    expect(topStatus(base).kind).toBe(StatusKind.ok);
  });

  it('puts a problem above the first payment', () => {
    const status = topStatus({
      ...base,
      problems: [{ title: 'WhatsApp desconectado', action }],
      payment,
    });
    expect(status.kind).toBe(StatusKind.problem);
  });

  it('asks for the first payment above tips', () => {
    const tip = { title: 'Tom de voz', action };
    expect(topStatus({ ...base, payment, tip }).kind).toBe(StatusKind.payment);
  });

  it('offers a tip when everything else is settled', () => {
    expect(topStatus({ ...base, tip: { title: 'Tom de voz', action } }).kind).toBe(StatusKind.tip);
  });
});

describe('isUrgent', () => {
  it('keeps "all fine" and tips out of the top of Início', () => {
    expect(isUrgent(topStatus(base))).toBe(false);
    expect(isUrgent(topStatus({ ...base, tip: { title: 'Tom de voz', action } }))).toBe(false);
    expect(isUrgent(topStatus({ ...base, payment }))).toBe(true);
    expect(isUrgent(topStatus({ ...base, problems: [{ title: 'WhatsApp', action }] }))).toBe(true);
  });
});
