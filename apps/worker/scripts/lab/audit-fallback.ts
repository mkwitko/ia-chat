import { DEPOSIT, HOURS, isOn, MIN_CANCEL_HOURS, SERVICES, Speaker } from '@app/ai/lab';
import { hhmm, localTime, timesIn } from './audit-text.ts';
import type { LabConversation, LabJob } from './conversation.ts';
import type { AllowedFacts } from './facts.ts';
import type { Snapshot } from './snapshot.ts';

// H-85 fallback: when no tool facts were kept (a caller without the collector), the allowed
// values come from the battery clinic's constants. Heuristic: the constants may drift from the
// rows actually seeded; facts.ts reads the database and the tool outputs instead.

const MINUTES_PER_HOUR = 60;

export function heuristicFacts(
  job: LabJob,
  { run, snapshot }: { run: LabConversation; snapshot: Snapshot },
): AllowedFacts {
  const hours = Object.values(HOURS).flatMap((windows) => windows.flat());
  const durations = SERVICES.map((service) => service.minutes / MINUTES_PER_HOUR).filter(
    Number.isInteger,
  );
  const instants = [
    ...snapshot.offered,
    ...snapshot.appointments.flatMap((item) => [item.startsAt, item.endsAt]),
    ...snapshot.payments.flatMap((row) => (row.expiresAt ? [row.expiresAt] : [])),
  ];
  const patient = run.lines.filter((line) => line.speaker === Speaker.patient);
  return {
    cents: new Set(SERVICES.map((service) => service.priceCents)),
    depositCents: new Set(isOn(job.cell.deposit) ? [DEPOSIT.amountCents] : []),
    times: new Set([
      ...[...hours, ...durations, MIN_CANCEL_HOURS].map((value) => hhmm(value)),
      ...instants.map(localTime),
      ...patient.flatMap((line) => timesIn(line.text)),
    ]),
  };
}
