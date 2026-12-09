import { AgendaError, CalendarSyncState, type AppointmentView } from '@app/db';
import { describe, expect, it } from 'vitest';
import { HANDED_OVER } from './agenda-support.ts';
import {
  DEPOSIT_NOT_CONFIRMED,
  NOT_PERSISTED,
  ReceiptKind,
  receiptOf,
  startedBooking,
  toToolOutput,
  TURN_CHANGED,
  type ActionReceipt,
  type RejectReason,
} from './receipt.ts';
import type { ToolEffects } from './shared-tools.ts';

// JOR-01 (H-124): every effect becomes a typed receipt, checked against the row read back after
// the commit; the model reads `toToolOutput` of it, the same output as before the receipts.

const view: AppointmentView = {
  id: '019b0000-0000-7000-8000-000000000001',
  startsAt: new Date('2027-01-04T12:00:00Z'),
  endsAt: new Date('2027-01-04T13:00:00Z'),
  serviceName: 'Sessão',
  professionalName: 'Dr. Exemplo',
  status: 'scheduled',
  calendarSync: CalendarSyncState.none,
};
const ok = { ok: true, value: view } as const;
const failed = (error: AgendaError) => ({ ok: false, error }) as const;
const TIMEZONE = 'America/Sao_Paulo';

const output = (receipt: ActionReceipt) => {
  const effects: ToolEffects = { handoff: false };
  return { out: toToolOutput(receipt, { timezone: TIMEZONE, effects }), handoff: effects.handoff };
};

describe('receiptOf', () => {
  it('a write the row confirms is created; a replay of the same key already_exists', () => {
    expect(receiptOf(ok, { reread: view, replay: false })).toEqual({
      kind: ReceiptKind.created,
      appointment: view,
    });
    expect(receiptOf(ok, { reread: view, replay: true }).kind).toBe(ReceiptKind.alreadyExists);
  });

  it('a row that is gone or differs after the commit is rejected as not_persisted', () => {
    const notPersisted = { kind: ReceiptKind.rejected, reason: NOT_PERSISTED };
    expect(receiptOf(ok, { reread: null, replay: false })).toEqual(notPersisted);
    const moved = { ...view, startsAt: new Date('2027-01-04T13:00:00Z') };
    expect(receiptOf(ok, { reread: moved, replay: false })).toEqual(notPersisted);
    expect(receiptOf(ok, { reread: { ...view, status: 'cancelled' }, replay: false })).toEqual(
      notPersisted,
    );
    const other = { ...view, professionalName: 'Dra. Outra' };
    expect(receiptOf(ok, { reread: other, replay: false })).toEqual(notPersisted);
  });

  it('a write without a professional name compares the rest', () => {
    const bare = { ...view, professionalName: undefined };
    expect(receiptOf({ ok: true, value: bare }, { reread: view, replay: false }).kind).toBe(
      ReceiptKind.created,
    );
  });

  it('maps the refusals: turn changed, slot unavailable, other reasons', () => {
    const none = { reread: null, replay: false };
    expect(receiptOf(failed(AgendaError.turnChanged), none)).toEqual({
      kind: ReceiptKind.turnChanged,
    });
    for (const code of [AgendaError.slotTaken, AgendaError.slotUnavailable])
      expect(receiptOf(failed(code), none)).toEqual({ kind: ReceiptKind.slotUnavailable, code });
    expect(receiptOf(failed(AgendaError.limitReached), none)).toEqual({
      kind: ReceiptKind.rejected,
      reason: AgendaError.limitReached,
    });
  });
});

describe('toToolOutput (the model reads what it read before)', () => {
  const booked = {
    agendamento: {
      id: view.id,
      servico: 'Sessão',
      profissional: 'Dr. Exemplo',
      status: 'scheduled',
      inicio: '2027-01-04T09:00:00-03:00',
      fim: '2027-01-04T10:00:00-03:00',
      dia_da_semana: 'segunda-feira',
    },
  };

  it('created and already_exists read the same appointment', () => {
    expect(output({ kind: ReceiptKind.created, appointment: view })).toEqual({
      out: booked,
      handoff: false,
    });
    expect(output({ kind: ReceiptKind.alreadyExists, appointment: view }).out).toEqual(booked);
  });

  it('turn changed and a pending deposit keep their fixed outputs', () => {
    expect(output({ kind: ReceiptKind.turnChanged })).toEqual({
      out: TURN_CHANGED,
      handoff: false,
    });
    expect(output({ kind: ReceiptKind.rejected, reason: AgendaError.depositPending })).toEqual({
      out: DEPOSIT_NOT_CONFIRMED,
      handoff: false,
    });
  });

  it('a calendar failure and not_persisted hand over; a late cancel hands over with the code', () => {
    const handedOverReasons: RejectReason[] = [
      AgendaError.notSynced,
      AgendaError.calendarUnavailable,
      NOT_PERSISTED,
    ];
    for (const reason of handedOverReasons)
      expect(output({ kind: ReceiptKind.rejected, reason })).toEqual({
        out: { erro: reason, efeito: HANDED_OVER },
        handoff: true,
      });
    expect(output({ kind: ReceiptKind.rejected, reason: AgendaError.tooLateToCancel })).toEqual({
      out: { erro: AgendaError.tooLateToCancel },
      handoff: true,
    });
  });

  it('a taken slot and other refusals are the bare code', () => {
    const code = AgendaError.slotTaken;
    expect(output({ kind: ReceiptKind.slotUnavailable, code })).toEqual({
      out: { erro: code },
      handoff: false,
    });
    expect(output({ kind: ReceiptKind.rejected, reason: AgendaError.limitReached })).toEqual({
      out: { erro: AgendaError.limitReached },
      handoff: false,
    });
  });
});

describe('startedBooking (JOR-02, H-126)', () => {
  it('a refused booking still started one; done or a stale turn did not', () => {
    expect(startedBooking({ kind: ReceiptKind.slotUnavailable, code: AgendaError.slotTaken })).toBe(
      true,
    );
    expect(startedBooking({ kind: ReceiptKind.rejected, reason: NOT_PERSISTED })).toBe(true);
    expect(startedBooking({ kind: ReceiptKind.turnChanged })).toBe(false);
    expect(startedBooking({ kind: ReceiptKind.created, appointment: view })).toBe(false);
  });
});
