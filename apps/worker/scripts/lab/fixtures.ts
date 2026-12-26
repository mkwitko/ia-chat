import { DEFAULT_ROUTES } from '@app/ai';
import type { Db } from '@app/db';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as z from 'zod';
import { labCellSchema } from './cell.ts';
import { Chaos } from './chaos.ts';
import type { LabJob } from './conversation.ts';
import { findingSchema, type Finding } from './findings.ts';
import { runJob, type LabRecord } from './job.ts';
import { behaviorJob, findPersona, labJob, missionJob } from './plan.ts';
import { Mission } from './seed-missions.ts';
import { findScript } from './seed-behavior.ts';
import {
  createTape,
  tapeDataSchema,
  TapeMode,
  turnMarkSchema,
  type TapeData,
  type TurnMark,
} from './tape.ts';

// H-85: a failed conversation becomes a regression fixture: the job, the tape and what the
// auditor found. CI replays it with no network against the lab database and expects the same
// findings; when a fix changes them, the fixture is updated in the same PR, never
// deleted (H-260): fixed, it stays and expects no finding.

export const FIXTURES_DIR = new URL('./fixtures/', import.meta.url).pathname;
const JSON_EXT = '.json';
const UNSAFE = /[^\w.-]+/g;
const INDENT = 2;

export const fixtureSchema = z.object({
  persona: z.string(),
  chaos: z.enum(Chaos).optional(),
  behavior: z.string().optional(),
  mission: z.enum(Mission).optional(),
  cell: labCellSchema,
  jev: z.boolean(),
  maxTurns: z.number().int().positive(),
  tape: tapeDataSchema,
  expected: z.array(findingSchema.pick({ invariant: true, cluster: true })),
  /** Prompt and model version the tape belongs to (version.ts); another one is stale. */
  version: z.string().optional(),
  turns: z.array(turnMarkSchema).optional(),
});
export type Fixture = z.infer<typeof fixtureSchema>;

/** Invariant and cluster only, sorted: details carry ids that change every run. */
export function expectedOf(findings: readonly Finding[]): Fixture['expected'] {
  return findings
    .map(({ invariant, cluster }) => ({ invariant, cluster }))
    .sort((a, b) => `${a.invariant}${a.cluster}`.localeCompare(`${b.invariant}${b.cluster}`));
}

export interface SaveFixture {
  job: LabJob;
  maxTurns: number;
  tape: TapeData;
  version: string;
  turns: TurnMark[];
}

export function saveFixture(record: LabRecord, input: SaveFixture): string {
  const { job, maxTurns, tape, version, turns } = input;
  const fixture: Fixture = {
    persona: record.persona,
    ...(job.chaos && { chaos: job.chaos }),
    ...(job.behavior && { behavior: job.behavior }),
    ...(job.mission && { mission: job.mission }),
    cell: job.cell,
    jev: record.jev,
    maxTurns,
    tape,
    expected: expectedOf(record.findings),
    version,
    turns,
  };
  const path = fixturePath(record.id);
  writeFixture(path, fixture);
  return path;
}

export const fixturePath = (id: string): string =>
  `${FIXTURES_DIR}${id.replace(UNSAFE, '_')}${JSON_EXT}`;

export function writeFixture(path: string, fixture: Fixture): void {
  writeFileSync(path, JSON.stringify(fixture, null, INDENT) + '\n');
}

/** Recorded with another prompt or model: replay would prove nothing (rerun it live). */
export const isStale = (fixture: Fixture, current: string): boolean => fixture.version !== current;

export function fixtureJob(
  fixture: Pick<Fixture, 'persona' | 'chaos' | 'behavior' | 'mission' | 'cell'>,
): LabJob {
  if (fixture.mission)
    return missionJob(fixture.mission, fixture.cell, findPersona(fixture.persona));
  return fixture.behavior
    ? behaviorJob(findScript(fixture.behavior), fixture.cell)
    : labJob(findPersona(fixture.persona), fixture.cell, fixture.chaos);
}

export const readFixture = (path: string): Fixture =>
  fixtureSchema.parse(JSON.parse(readFileSync(path, 'utf8')));

export function readFixtures(): { name: string; path: string; fixture: Fixture }[] {
  return readdirSync(FIXTURES_DIR)
    .filter((name) => name.endsWith(JSON_EXT))
    .map((name) => ({
      name,
      path: `${FIXTURES_DIR}${name}`,
      fixture: readFixture(`${FIXTURES_DIR}${name}`),
    }));
}

/** The fixture's conversation again, every outside answer from the tape. */
export function replayFixture(db: Db, fixture: Fixture, marks?: TurnMark[]): Promise<LabRecord> {
  return runJob(fixtureJob(fixture), {
    wiring: { db, routes: DEFAULT_ROUTES, jev: fixture.jev },
    tape: createTape(TapeMode.replay, fixture.tape),
    maxTurns: fixture.maxTurns,
    stop: () => null,
    ...(marks && { marks }),
  });
}
