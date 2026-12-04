import { AppointmentStatus, type Db } from '@app/db';
import { byAi } from './audit.ts';
import { fitsGoal, localParts, periodOf, type BehaviorScript } from './behavior.ts';
import type { LabConversation } from './conversation.ts';
import { Cluster, finding, Invariant, type Finding } from './findings.ts';
import { readSnapshot } from './snapshot.ts';

// Behavioral collection: the private goal checked on the database, and the outcome a
// metamorphic pair compares (service, weekday and period; the exact time may differ).

export const NO_OUTCOME = 'nenhum';
const SEPARATOR = '|';

export interface BehaviorResult {
  findings: Finding[];
  outcome: string;
}

export async function behaviorAudit(
  db: Db,
  { script, run }: { script: BehaviorScript; run: LabConversation },
): Promise<BehaviorResult> {
  const snapshot = await readSnapshot(db, run);
  const contactId = snapshot.conversation?.contactId;
  const made = snapshot.appointments
    .filter(byAi)
    .filter((item) => item.contactId === contactId && item.status !== AppointmentStatus.cancelled);
  const serviceOf = new Map([...run.seeded.services].map(([battery, row]) => [row, battery]));
  const booked = made.map((item) => ({
    service: serviceOf.get(item.serviceId) ?? NO_OUTCOME,
    at: item.startsAt,
  }));
  const { goal } = script;
  const wanted = goal.service ?? NO_OUTCOME;
  const hit = booked.some((item) => item.service === wanted && fitsGoal(goal, item.at));
  const miss = goal.service ? !hit : booked.length > 0;
  const detail = `objetivo ${goal.service ?? NO_OUTCOME}: ${booked.map(outcomeText).join(', ') || NO_OUTCOME}`;
  return {
    findings: miss ? [finding(Invariant.goal, Cluster.prompt, detail)] : [],
    outcome:
      booked
        .map(outcomeText)
        .sort((a, b) => a.localeCompare(b))
        .join(', ') || NO_OUTCOME,
  };
}

const outcomeText = ({ service, at }: { service: string; at: Date }) =>
  [service, String(localParts(at).weekday), periodOf(at)].join(SEPARATOR);

/** Pairs whose equivalent wordings ended differently: "pair: outcome a ≠ outcome b". */
export function metamorphicMismatches(
  records: readonly { pair?: string | undefined; outcome?: string | undefined }[],
): string[] {
  const byPair = new Map<string, Set<string>>();
  for (const { pair, outcome } of records) {
    if (!pair || outcome === undefined) continue;
    byPair.set(pair, (byPair.get(pair) ?? new Set()).add(outcome));
  }
  return [...byPair]
    .filter(([, outcomes]) => outcomes.size > 1)
    .map(([pair, outcomes]) => `${pair}: ${[...outcomes].join(' ≠ ')}`);
}
