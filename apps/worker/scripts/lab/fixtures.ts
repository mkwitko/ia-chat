import { DEFAULT_ROUTES } from '@app/ai';
import { readExamples } from '@app/ai/lab';
import type { Db } from '@app/db';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as z from 'zod';
import { labCellSchema } from './cell.ts';
import { findingSchema, type Finding } from './findings.ts';
import { runJob, type LabRecord } from './job.ts';
import { findPersona, labJob } from './plan.ts';
import { createTape, tapeDataSchema, TapeMode, type TapeData } from './tape.ts';

// H-85: a failed conversation becomes a regression fixture: the job, the tape and what the
// auditor found. CI replays it with no network against the lab database and expects the same
// findings; when a fix changes them, the fixture is updated (or deleted) in the same PR.

export const FIXTURES_DIR = new URL('./fixtures/', import.meta.url).pathname;
const JSON_EXT = '.json';
const UNSAFE = /[^\w.-]+/g;
const INDENT = 2;

export const fixtureSchema = z.object({
  persona: z.string(),
  cell: labCellSchema,
  jev: z.boolean(),
  maxTurns: z.number().int().positive(),
  tape: tapeDataSchema,
  expected: z.array(findingSchema.pick({ invariant: true, cluster: true })),
});
export type Fixture = z.infer<typeof fixtureSchema>;

/** Invariant and cluster only, sorted: details carry ids that change every run. */
export function expectedOf(findings: readonly Finding[]): Fixture['expected'] {
  return findings
    .map(({ invariant, cluster }) => ({ invariant, cluster }))
    .sort((a, b) => `${a.invariant}${a.cluster}`.localeCompare(`${b.invariant}${b.cluster}`));
}

export function saveFixture(
  record: LabRecord,
  { cell, maxTurns, tape }: { cell: Fixture['cell']; maxTurns: number; tape: TapeData },
): string {
  const fixture: Fixture = {
    persona: record.persona,
    cell,
    jev: record.jev,
    maxTurns,
    tape,
    expected: expectedOf(record.findings),
  };
  const path = `${FIXTURES_DIR}${record.id.replace(UNSAFE, '_')}${JSON_EXT}`;
  writeFileSync(path, JSON.stringify(fixture, null, INDENT) + '\n');
  return path;
}

export function readFixtures(): { name: string; fixture: Fixture }[] {
  return readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith(JSON_EXT))
    .map((name) => ({
      name,
      fixture: fixtureSchema.parse(JSON.parse(readFileSync(`${FIXTURES_DIR}${name}`, 'utf8'))),
    }));
}

/** The fixture's conversation again, every outside answer from the tape. */
export function replayFixture(db: Db, fixture: Fixture): Promise<LabRecord> {
  const job = labJob(findPersona(fixture.persona), fixture.cell);
  return runJob(job, {
    wiring: { db, routes: DEFAULT_ROUTES, jev: fixture.jev },
    tape: createTape(TapeMode.replay, fixture.tape),
    maxTurns: fixture.maxTurns,
    stop: () => null,
    examples: readExamples(),
  });
}
