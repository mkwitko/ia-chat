import { DEFAULT_ROUTES, routeTable } from '@app/ai';
import { EndReason, Speaker } from '@app/ai/lab';
import { createDb, AppointmentCreator, type Db } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { labCellSchema } from './cell.ts';
import { isStale, readFixtures, replayFixture } from './fixtures.ts';
import { BehaviourCheck, checkReplay, replayLine } from './replay-check.ts';
import { promptVersion } from './version.ts';
import { LAB_DB_ENV, labDatabaseUrl } from './guard.ts';
import { runJob } from './job.ts';
import { findPersona, labJob } from './plan.ts';
import { createTape, TapeMode, type TapeData } from './tape.ts';
import { Invariant } from './findings.ts';

// H-85: the lab with no network. A hand-written tape drives one booking through the real worker
// turn on the lab database (prefilter, agent, validator, agenda tools, send lock, auditor); then
// every saved failure fixture is replayed and must find the same invariants as when recorded.
// Runs where LAB_DATABASE_URL points at a lab database (CI creates it with scripts/lab-db.sh).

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

const tape: TapeData = {
  model: [
    call('consultar_horarios', { servico: SERVICE, a_partir_de: '2027-01-05' }),
    text('Tenho amanhã no fim da manhã. Pode ser?'),
    call('agendar', {
      servico: SERVICE,
      inicio: SLOT,
      nome_paciente: 'Carlos Teste',
      confirmado: true,
    }),
    text('Prontinho, ficou agendado. Qualquer coisa é só chamar.'),
  ],
  jev: [],
  patient: [{ text: 'pode ser. Carlos', usage: { input: 10, output: 5 } }],
  judge: [
    { text: '{"verdict":"pass","failures":[],"note":"ok"}', usage: { input: 10, output: 5 } },
  ],
};

const cell = labCellSchema.parse({
  identity: 'assistant',
  formality: 'informal',
  emoji: 'never',
  length: 'short',
  bookingInvite: 'proactive',
  autonomy: 'auto',
  prices: 'allowed',
  playbook: 'off',
  deposit: 'off',
  googleBusy: 'off',
  plan: 'agenda',
  knowledge: 'on',
});

describe.skipIf(!enabled)('lab replay (no network)', () => {
  it('books through the real turn and the auditor finds nothing wrong', async () => {
    const db = labDb();
    const job = labJob(findPersona('mal-humorado'), cell);
    const record = await runJob(job, {
      wiring: { db, routes: DEFAULT_ROUTES, jev: false },
      tape: createTape(TapeMode.replay, tape),
      maxTurns: 2,
      stop: () => null,
      examples: [],
    });
    expect(record.error).toBeNull();
    expect(record.findings).toEqual([]);
    expect(record.lines.filter((line) => line.speaker === Speaker.clinic)).toHaveLength(2);
    // The record's own tenant: other test files seed tenants at the same time.
    const tenantId = record.tenantId ?? '';
    const booked = await db.withTenant(tenantId, (tx) =>
      tx.appointment.findMany({ where: { createdBy: AppointmentCreator.ai } }),
    );
    expect(booked.map((item) => item.startsAt.toISOString())).toEqual([
      new Date(SLOT).toISOString(),
    ]);
  });

  it('stops cleanly at the end of the tape when the conversation runs longer', async () => {
    const db = labDb();
    const job = labJob(findPersona('mal-humorado'), cell);
    // The model answers the first turn only; the patient would go on for more turns.
    const short: TapeData = { ...tape, model: tape.model.slice(0, 2) };
    const record = await runJob(job, {
      wiring: { db, routes: DEFAULT_ROUTES, jev: false },
      tape: createTape(TapeMode.replay, short),
      maxTurns: 4,
      stop: () => null,
      examples: [],
    });
    expect(record.error).toBeNull();
    expect(record.endedBy).toBe(EndReason.maxTurns);
    expect(record.findings.map((item) => item.invariant)).not.toContain(Invariant.crashed);
    expect(record.findings.map((item) => item.invariant)).not.toContain(Invariant.turnFailed);
  });

  // Every fixture, stale or not, replays its recorded answers through today's code: the
  // code-level invariants must not change. A stale fixture's behaviour (goal, judge) is only
  // reported: it needs a live re-record (replay-check.ts).
  const current = promptVersion(routeTable(process.env.AI_ROUTES));
  for (const { name, fixture } of readFixtures()) {
    const stale = isStale(fixture, current);
    it(`fixture ${name} keeps its code-level invariants`, async () => {
      const record = await replayFixture(labDb(), fixture);
      const check = checkReplay(fixture, record.findings, stale);
      if (stale) console.warn(replayLine(name, check));
      expect(check.codeSame, JSON.stringify(check.got)).toBe(true);
      expect(check.behaviour).not.toBe(BehaviourCheck.changed);
    });
  }
});
