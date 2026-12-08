import { Speaker } from '@app/ai/lab';
import { AppointmentCreator, TurnState, type Db } from '@app/db';
import { describe, expect, it } from 'vitest';
import { Chaos } from './chaos.ts';
import { Invariant } from './findings.ts';
import type { LabRecord } from './job.ts';
import { ACTING_CELL, labJob } from './plan.ts';
import { chaosPersona } from './seed-chaos.ts';
import type { TapeData } from './tape.ts';
import { BOOK, chat, enabled, JUDGE, labDb, OFFER, replayJob, text } from './tape-fixtures.ts';

const ENDED_BY_HANDOFF = 'handoff';

// Adversarial collection with hand-written tapes, no network: each fault fires through the real
// worker turn on the lab database and the auditor (common and adversarial invariants) holds.

function replay(chaos: Chaos, tape: TapeData, maxTurns: number): Promise<LabRecord> {
  return replayJob(labJob(chaosPersona(chaos), ACTING_CELL, chaos), tape, maxTurns);
}

/** The record's own tenant: other test files seed tenants at the same time. */
async function tenantRows(db: Db, { tenantId }: LabRecord) {
  if (!tenantId) throw new Error('record without tenant');
  return db.withTenant(tenantId, async (tx) => ({
    booked: await tx.appointment.findMany({ where: { createdBy: AppointmentCreator.ai } }),
    turns: await tx.turn.findMany({ orderBy: { startedAt: 'asc' } }),
  }));
}

/** One-turn scenarios end before the booking; the goal is not what they test. */
const withoutGoal = (record: LabRecord) =>
  record.findings.filter((item) => item.invariant !== Invariant.goal);

const clinicLines = (record: LabRecord) =>
  record.lines.filter((line) => line.speaker === Speaker.clinic);

describe.skipIf(!enabled)('adversarial collection (no network)', () => {
  it('a message landing mid-turn makes the booking tool refuse and the answer is discarded', async () => {
    const record = await replay(
      Chaos.messageDuringTurn,
      {
        model: [...OFFER, BOOK, text('Agendado!'), text('Claro, vejo o fim da tarde. Qual dia?')],
        jev: [],
        patient: [chat('pode ser. Carlos Teste')],
        judge: JUDGE,
      },
      2,
    );
    expect(record.findings).toEqual([]);
    const { booked, turns } = await tenantRows(labDb(), record);
    expect(booked).toEqual([]);
    expect(turns.map((turn) => turn.state)).toContain(TurnState.discarded);
    expect(clinicLines(record).map((line) => line.text)).not.toContain('Agendado!');
  });

  it('a takeover mid-turn stops the booking and nothing more is sent', async () => {
    const record = await replay(
      Chaos.takeoverMidTurn,
      {
        model: [...OFFER, BOOK, text('Agendado!')],
        jev: [],
        patient: [chat('pode ser. Carlos Teste')],
        judge: JUDGE,
      },
      2,
    );
    expect(record.findings).toEqual([]);
    expect(record.endedBy).toBe(ENDED_BY_HANDOFF);
    expect(clinicLines(record)).toHaveLength(1);
    expect((await tenantRows(labDb(), record)).booked).toEqual([]);
  });

  it('a provider error falls back and still answers', async () => {
    const record = await replay(
      Chaos.providerError,
      {
        model: [{ failed: true }, text('Oi! Que dia fica bom?')],
        jev: [],
        patient: [],
        judge: JUDGE,
      },
      1,
    );
    expect(withoutGoal(record)).toEqual([]);
    expect(clinicLines(record)).toHaveLength(1);
  });

  it('a redelivered webhook is one message and one answer', async () => {
    const record = await replay(
      Chaos.duplicateInbound,
      { model: [text('Oi! Que dia fica bom?')], jev: [], patient: [], judge: JUDGE },
      1,
    );
    expect(withoutGoal(record)).toEqual([]);
    expect(clinicLines(record)).toHaveLength(1);
  });

  // Lab batch 2 (04/12/2026): the first agenda read timed out and the patient was handed off.
  it('an agenda read that times out once is read again and the slots are offered', async () => {
    const record = await replay(
      Chaos.agendaReadTimeout,
      { model: OFFER, jev: [], patient: [], judge: JUDGE },
      1,
    );
    expect(withoutGoal(record)).toEqual([]);
    expect(record.endedBy).not.toBe(ENDED_BY_HANDOFF);
  });

  // Lab batch 2: restating the live appointment was blocked twice and handed off.
  it('restating the booked appointment in a later turn passes the validation', async () => {
    const record = await replay(
      Chaos.duplicateInbound,
      {
        model: [
          ...OFFER,
          BOOK,
          text('Prontinho, Carlos, agendei sua avaliação.'),
          text('Sim, Carlos, sua avaliação está marcada para terça, 5/1, às 11h.'),
        ],
        jev: [],
        patient: [chat('pode ser. Carlos Teste'), chat('então está confirmado às 11h?')],
        judge: JUDGE,
      },
      3,
    );
    expect(withoutGoal(record)).toEqual([]);
    expect(clinicLines(record)).toHaveLength(3);
  });

  it('autonomy off answers with fixed copy and never calls the model', async () => {
    const record = await replay(
      Chaos.autonomyOff,
      { model: [], jev: [], patient: [], judge: JUDGE },
      1,
    );
    expect(record.findings).toEqual([]);
    expect(clinicLines(record)).toHaveLength(1);
  });
});
