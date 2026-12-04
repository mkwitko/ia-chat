import { timesIn as validatorTimes, type AiGateway, type GenerateResult } from '@app/ai';
import { ALL_PERSONAS } from '@app/ai/lab';
import { describe, expect, it } from 'vitest';
import { heuristicFacts } from './audit-fallback.ts';
import { inventedTimes } from './audit-text.ts';
import type { LabConversation } from './conversation.ts';
import { allowedFacts, factCollector } from './facts.ts';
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
    await collector.wrap(gateway).generate({} as never);
    expect(collector.facts().times).toEqual(['16:30']);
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
