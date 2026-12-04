import type { Db } from '@app/db';
import { expectedOf, replayFixture, type Fixture } from './fixtures.ts';
import { TapeChannel, type TapeData, type TurnMark } from './tape.ts';

// H-85 trace reduction: a failing conversation is cut down to the fewest patient turns that
// still break the same invariants. Each candidate drops one turn (its patient message and the
// model and Jev answers of that turn) and is replayed from the tape: no new model call. A
// candidate the tape cannot finish, or that fails differently, is discarded. Greedy, from the
// last turn back (a one-at-a-time ddmin): good enough for conversations of a few turns.

const MIN_TURNS = 1;

/** The fixture without patient turn k (1-based; the opening, turn 0, always stays). */
export function withoutTurn(fixture: Fixture, k: number): Fixture | null {
  const marks = fixture.turns ?? [];
  const mark = marks[k - 1];
  if (!mark || fixture.behavior) return null;
  const next = marks[k];
  const cut = (channel: typeof TapeChannel.model | typeof TapeChannel.jev, from: number) => {
    const list = fixture.tape[channel];
    const to = next ? next[channel] : list.length;
    return [...list.slice(0, from), ...list.slice(to)];
  };
  const patient = fixture.tape.patient;
  const tape: TapeData = {
    ...fixture.tape,
    model: cut(TapeChannel.model, mark.model),
    jev: cut(TapeChannel.jev, mark.jev),
    patient: [...patient.slice(0, mark.patient), ...patient.slice(mark.patient + 1)],
  };
  return { ...fixture, tape, maxTurns: Math.max(MIN_TURNS, fixture.maxTurns - 1) };
}

const same = (a: Fixture['expected'], b: Fixture['expected']) =>
  JSON.stringify(a) === JSON.stringify(b);

/** The smallest fixture found that replays to the same invariants (the input when none is). */
export async function reduceFixture(db: Db, fixture: Fixture): Promise<Fixture> {
  if (!fixture.expected.length) return fixture;
  let best = fixture;
  for (let k = best.turns?.length ?? 0; k >= MIN_TURNS; k -= 1) {
    const candidate = withoutTurn(best, k);
    if (!candidate) continue;
    const marks: TurnMark[] = [];
    const record = await replayFixture(db, candidate, marks).catch(() => null);
    if (record && !record.error && same(expectedOf(record.findings), best.expected))
      best = { ...candidate, turns: marks };
  }
  return best;
}
