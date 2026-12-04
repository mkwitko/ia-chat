import { DEFAULT_ROUTES } from '@app/ai';
import { Speaker } from '@app/ai/lab';
import { AppointmentCreator, createDb, TurnState, type Db } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { Chaos } from './chaos.ts';
import { Invariant } from './findings.ts';
import { LAB_DB_ENV, labDatabaseUrl } from './guard.ts';
import { runJob, type LabRecord } from './job.ts';
import { CHAOS_CELL, labJob } from './plan.ts';
import { chaosPersona } from './seed-chaos.ts';
import { createTape, TapeMode, type TapeData } from './tape.ts';

// Adversarial collection with hand-written tapes, no network: each fault fires through the real
// worker turn on the lab database and the auditor (common and adversarial invariants) holds.

const enabled = Boolean(process.env[LAB_DB_ENV]);
const pool = enabled ? createDb(labDatabaseUrl(process.env), { max: 4 }) : null;
afterAll(() => pool?.client.$disconnect());
const labDb = (): Db => {
  if (!pool) throw new Error(`${LAB_DB_ENV} is not set`);
  return pool;
};

const usage = {
  inputTokens: { total: 900, noCache: 900, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 30, text: 30, reasoning: 0 },
};
const text = (value: string) => ({
  content: [{ type: 'text', text: value }],
  finishReason: { unified: 'stop', raw: 'stop' },
  usage,
  warnings: [],
});
const call = (toolName: string, input: object) => ({
  content: [
    { type: 'tool-call', toolCallId: `call-${toolName}`, toolName, input: JSON.stringify(input) },
  ],
  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
  usage,
  warnings: [],
});
const SERVICE = 'Avaliação quiropráxica (primeira consulta)';
const SLOT = '2027-01-05T11:00:00-03:00';
const OFFER = [
  call('consultar_horarios', { servico: SERVICE, a_partir_de: '2027-01-05' }),
  text('Tenho amanhã no fim da manhã. Pode ser?'),
];
const BOOK = call('agendar', {
  servico: SERVICE,
  inicio: SLOT,
  nome_paciente: 'Carlos Teste',
  confirmado: true,
});
const chat = (value: string) => ({ text: value, usage: { input: 10, output: 5 } });
const JUDGE = [chat('{"verdict":"pass","failures":[],"note":"ok"}')];

async function replay(chaos: Chaos, tape: TapeData, maxTurns: number): Promise<LabRecord> {
  return runJob(labJob(chaosPersona(chaos), CHAOS_CELL, chaos), {
    wiring: { db: labDb(), routes: DEFAULT_ROUTES, jev: false },
    tape: createTape(TapeMode.replay, tape),
    maxTurns,
    stop: () => null,
    examples: [],
  });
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
        patient: [chat('pode ser')],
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
        patient: [chat('pode ser')],
        judge: JUDGE,
      },
      2,
    );
    expect(record.findings).toEqual([]);
    expect(record.endedBy).toBe('handoff');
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
