import type { RouteTable } from '@app/ai/lab';
import type { Db } from '@app/db';
import { isStale, readFixtures, replayFixture } from './fixtures.ts';
import { BehaviourCheck, checkReplay, replayLine } from './replay-check.ts';
import { reduceSaved } from './live.ts';
import { promptVersion } from './version.ts';

// H-85: what the lab does with its fixtures and no network: replay (code-level invariants on
// every fixture; behaviour only on the current ones), and trace reduction of the saved failures.

export async function replayAll(db: Db, routes: RouteTable): Promise<void> {
  const current = promptVersion(routes);
  let changed = 0;
  for (const { name, fixture } of readFixtures()) {
    const record = await replayFixture(db, fixture);
    const check = checkReplay(fixture, record.findings, isStale(fixture, current));
    if (!check.codeSame || check.behaviour === BehaviourCheck.changed) changed += 1;
    console.log(replayLine(name, check));
  }
  console.log(`${String(changed)} fixture(s) mudaram.`);
  if (changed) process.exitCode = 1;
}

export async function reduceAll(db: Db): Promise<void> {
  for (const { name, path } of readFixtures()) {
    const removed = await reduceSaved(db, path);
    console.log(`${name}: ${String(removed)} turno(s) a menos`);
  }
}
