import type { RouteTable } from '@app/ai/lab';
import type { Db } from '@app/db';
import { expectedOf, isStale, readFixtures } from './fixtures.ts';
import { replayFixture } from './fixtures.ts';
import { reduceSaved } from './live.ts';
import { promptVersion } from './version.ts';

// H-85: what the lab does with its fixtures and no network: replay (stale ones skipped and
// named), and trace reduction of the saved failures.

export async function replayAll(db: Db, routes: RouteTable): Promise<void> {
  const current = promptVersion(routes);
  let changed = 0;
  for (const { name, fixture } of readFixtures()) {
    if (isStale(fixture, current)) {
      console.log(`VENCIDA ${name} (prompt ou modelo mudou: pnpm lab --rerun-stale)`);
      continue;
    }
    const record = await replayFixture(db, fixture);
    const same = JSON.stringify(expectedOf(record.findings)) === JSON.stringify(fixture.expected);
    if (!same) changed += 1;
    console.log(`${same ? 'igual' : 'MUDOU'} ${name}`);
  }
  console.log(`${String(changed)} fixture(s) mudaram.`);
}

export async function reduceAll(db: Db): Promise<void> {
  for (const { name, path } of readFixtures()) {
    const removed = await reduceSaved(db, path);
    console.log(`${name}: ${String(removed)} turno(s) a menos`);
  }
}
