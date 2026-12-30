import { parseStart } from '@app/ai/lab';
import type { ConversationControl, Db, JourneyEventKind } from '@app/db';
import { isDeepStrictEqual } from 'node:util';
import type { ExpectedState } from './schema.ts';

// H-139: the patient's rows after a turn, read from the lab database inside the tenant, and the
// comparison with the turn's expected state. A state assertion outranks a text assertion.

export interface ScenarioState {
  appointments: { start: string; status: string; people: number }[];
  contactName: string | null;
  control: ConversationControl | null;
  journey: JourneyEventKind[];
  waitlist: { periods: string[]; weekdays: number[] }[];
}

export interface StateScope {
  tenantId: string;
  bsuid: string;
  conversationId: string | null;
}

export async function readState(db: Db, scope: StateScope): Promise<ScenarioState> {
  return db.withTenant(scope.tenantId, async (tx) => {
    const contact = await tx.contact.findFirstOrThrow({ where: { bsuid: scope.bsuid } });
    const contactId = contact.id;
    const appointments = await tx.appointment.findMany({
      where: { contactId },
      orderBy: { startsAt: 'asc' },
    });
    const conversation = scope.conversationId
      ? await tx.conversation.findUnique({ where: { id: scope.conversationId } })
      : null;
    const journey = await tx.journeyEvent.findMany({ where: { contactId } });
    const waitlist = await tx.slotWaitlistEntry.findMany({
      where: { contactId },
      orderBy: { createdAt: 'asc' },
    });
    return {
      waitlist: waitlist.map((row) => ({ periods: row.periods, weekdays: row.weekdays })),
      appointments: appointments.map((row) => ({
        start: row.startsAt.toISOString(),
        status: row.status,
        people: row.people,
      })),
      contactName: contact.name,
      control: conversation?.control ?? null,
      journey: journey.map((event) => event.kind),
    };
  });
}

const iso = (start: string) => parseStart(start).toISOString();
const shown = (value: unknown) => JSON.stringify(value);

export function assertState(state: ScenarioState, expected: ExpectedState): string[] {
  const failures: string[] = [];
  const differs = (field: string, want: unknown, got: unknown) => {
    if (!isDeepStrictEqual(want, got))
      failures.push(`state ${field}: expected ${shown(want)}, got ${shown(got)}`);
  };
  if (expected.appointments) {
    const want = expected.appointments.map((item) => ({ ...item, start: iso(item.start) }));
    differs('appointments', want, state.appointments);
  }
  if (expected.contactName !== undefined)
    differs('contactName', expected.contactName, state.contactName);
  if (expected.control) differs('control', expected.control, state.control);
  if (expected.waitlist) differs('waitlist', expected.waitlist, state.waitlist);
  const missing = (expected.journey ?? []).filter((kind) => !state.journey.includes(kind));
  if (missing.length) failures.push(`state journey: missing ${missing.join(', ')}`);
  return failures;
}
