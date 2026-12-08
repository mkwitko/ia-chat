import { timesIn as validatorTimes, type AiGateway, type GenerateResult } from '@app/ai';
import { ALL_PERSONAS, Speaker } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { heuristicFacts } from './audit-fallback.ts';
import { inventedTimes } from './audit-text.ts';
import type { LabConversation } from './conversation.ts';
import { allowedFacts, factCollector } from './facts.ts';
import { cellFacts, interleave, OPT_OUT_FACT } from './judge-input.ts';
import { ACTING_CELL, labJob } from './plan.ts';
import { seedCell } from './seed-cell.ts';
import type { Snapshot } from './snapshot.ts';
import { enabled, labDb } from './tape-fixtures.ts';

// H-85 auditor precision: allowed values come from the tools' outputs and the tenant's rows
// (the validator's sources); the clinic constants are only the fallback.

const SLOT_TOOL = {
  role: 'tool',
  content: [
    {
      type: 'tool-result',
      toolCallId: 'c1',
      toolName: 'consultar_horarios',
      output: { type: 'json', value: { horarios: [{ inicio: '2027-01-05T16:30:00-03:00' }] } },
    },
  ],
} as const;
const result = { text: 'ok', messages: [SLOT_TOOL] } as unknown as GenerateResult;
const gateway = { generate: () => Promise.resolve(result) } as unknown as AiGateway;
const EMPTY_SNAPSHOT = { offered: [], appointments: [], payments: [] } as unknown as Snapshot;
const persona = ALL_PERSONAS[0];

describe('fact collector', () => {
  it('keeps what the tools returned, read as the validator reads it', async () => {
    const collector = factCollector();
    await collector.wrap(gateway).generate({ messages: [] } as never);
    expect(collector.facts().times).toEqual(['16:30']);
  });

  it('keeps one line when the validation retry repeats the same call (H-118)', async () => {
    const collector = factCollector();
    const wrapped = collector.wrap(gateway);
    await wrapped.generate({ messages: [] } as never);
    await wrapped.generate({ messages: [] } as never);
    expect(collector.outputs()).toHaveLength(1);
  });
});

describe('judge facts (H-118)', () => {
  it('tells the judge the opt-out answer is backed by the code', () => {
    if (!persona) throw new Error('no persona');
    expect(cellFacts(labJob(persona, ACTING_CELL))).toContain(OPT_OUT_FACT);
  });
});

describe('fallback (no tool facts)', () => {
  it('allows the clinic constants and flags a time nobody offered', () => {
    if (!persona) throw new Error('no persona');
    const run = { lines: [] } as unknown as LabConversation;
    const allowed = heuristicFacts(labJob(persona, ACTING_CELL), { run, snapshot: EMPTY_SNAPSHOT });
    expect(inventedTimes(['abrimos às 8h; tenho 16h30'], allowed.times)).toEqual([
      'mensagem 1: 16:30',
    ]);
  });
});

describe.skipIf(!enabled)('allowed facts from the database and the tools', () => {
  it("allows the tool's slot and the tenant's own hours and notice, nothing else", async () => {
    if (!persona) throw new Error('no persona');
    const db = labDb();
    const seeded = await seedCell(db, ACTING_CELL, persona);
    const run = { seeded, lines: [] } as unknown as LabConversation;
    const tools = { cents: [], times: ['16:30'], actions: [], links: [] };
    const allowed = await allowedFacts(db, { run, snapshot: EMPTY_SNAPSHOT, tools });
    const texts = ['tenho 16h30; atendemos das 8h às 18h; cancele até 24h antes; ou 13h?'];
    expect(inventedTimes(texts, allowed.times, validatorTimes)).toEqual(['mensagem 1: 13:00']);
    expect(allowed.cents.has(18_000)).toBe(true);
  });
});

// H-91: the judge reads each tool line right before the reply it ran for.
describe('judge tool lines in order', () => {
  it('puts a result before its reply and leftovers at the end', () => {
    const lines = [
      { speaker: Speaker.patient, text: 'oi' },
      { speaker: Speaker.clinic, text: 'tenho 8h' },
      { speaker: Speaker.patient, text: 'pode ser' },
      { speaker: Speaker.clinic, text: 'remarquei' },
    ];
    const tools = [
      { tool: 'consultar_horarios', output: null, reply: 0 },
      { tool: 'remarcar', output: null, reply: 1 },
      { tool: 'transferir', output: null, reply: 5 },
    ];
    const order = interleave(lines, tools).map(({ text }) => text.split(' ')[0]);
    expect(order).toEqual([
      'oi',
      'consultar_horarios',
      'tenho',
      'pode',
      'remarcar',
      'remarquei',
      'transferir',
    ]);
  });
});
