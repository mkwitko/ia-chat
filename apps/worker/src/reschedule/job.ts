import {
  ChatRescheduleOutcome,
  bookFromChat,
  moveFromChat,
  type CalendarResolver,
  type ChatBookRequest,
  type Db,
} from '@app/db';
import { adoptMentions } from '../agent/calendar-adopt.ts';
import { calendarMentions, type Mention } from '../agent/calendar-match.ts';
import { NotifyReason } from '../notify/reasons.ts';
import type { HealthGuard } from '../agent/health-guard.ts';
import { bookedFor } from './booked-for.ts';
import { decidedStart, type ChatDecider, type Decision } from './decide.ts';
import { LIVE, load, type Loaded, type RescheduleTarget } from './load.ts';

export type { RescheduleTarget };

// H-227 (owner, 22/12/2026): the professional rescheduled in the chat ("vem 9 então"); after a
// quiet wait the appointment follows by itself and the panel offers "Desfazer". Never a message
// to the patient from here: the professional already told them (the booking's own confirmation
// template is planned again, as for any move).

const CALENDAR_VISIT = 'Atendimento';
export const NOTHING = 'nothing';
export type JobOutcome = ChatRescheduleOutcome | typeof NOTHING;

export interface RescheduleJobDeps {
  db: Db;
  decide: ChatDecider;
  calendar?: CalendarResolver | undefined;
  now?: () => Date;
  /** H-275: the check a name passes before it is stored; without it no name is. */
  health?: ((target: RescheduleTarget) => HealthGuard) | undefined;
  /** H-258, H-265: the agreed time was taken, or a new visit was booked: the professional hears. */
  tell?: ((target: RescheduleTarget, reason: NotifyReason) => void) | undefined;
}

export async function runChatReschedule(
  deps: RescheduleJobDeps,
  target: RescheduleTarget,
): Promise<JobOutcome> {
  const now = deps.now?.() ?? new Date();
  const { tenantId, conversationId } = target;
  const stored = await deps.db.withTenant(tenantId, (tx) => load(tx, { target, now }));
  if (!stored) return NOTHING;
  // H-265: nothing booked here, but the professional may have the visit in Google by the name.
  const lookup = { ...deps, tenantId, conversationId, contactId: stored.contactId, now };
  const inGoogle = stored.appointments.length > 0 ? [] : await calendarMentions(lookup);
  const mentions = inGoogle.filter((mention) => mention.start > now);
  const loaded = mentions.length > 0 ? { ...stored, appointments: mentions.map(listed) } : stored;
  const decision = await deps.decide(loaded);
  const change = acceptable(decision, loaded);
  if (!change) {
    // H-301: the professional wrote it in Google themselves: the visit enters our agenda as it is.
    await adoptMentions(lookup, mentions);
    return NOTHING;
  }
  const calendar = (await deps.calendar?.(tenantId)) ?? undefined;
  const { startsAt } = change;
  const request = {
    tenantId,
    conversationId,
    contactId: loaded.contactId,
    startsAt,
    now,
    calendar,
  };
  if (change.appointmentId === null) {
    const attendeeName = await attendeeOf(deps, target, { decision, loaded });
    return bookNew(deps, { target, lookup, request: { ...request, attendeeName } });
  }
  const mention = mentions.find((one) => one.eventId === change.appointmentId);
  const appointmentId = mention ? await adopted(lookup, mention) : change.appointmentId;
  if (!appointmentId) return NOTHING;
  const outcome = await moveFromChat(deps.db, { ...request, appointmentId });
  if (outcome === ChatRescheduleOutcome.failed) deps.tell?.(target, NotifyReason.chatMoveFailed);
  return outcome ?? NOTHING;
}

async function bookNew(
  deps: RescheduleJobDeps,
  {
    target,
    lookup,
    request,
  }: { target: RescheduleTarget; lookup: Lookup; request: ChatBookRequest },
): Promise<JobOutcome> {
  if (await adoptedAt(lookup, request.startsAt, request.attendeeName)) return NOTHING;
  const outcome = await bookFromChat(deps.db, request);
  if (outcome) deps.tell?.(target, BOOK_NOTICE[outcome]);
  return outcome ?? NOTHING;
}

type Lookup = Parameters<typeof adoptMentions>[0] & Parameters<typeof calendarMentions>[0];

/** H-301: their own event at that time, under the name of who comes, is this visit, not a clash. */
async function adoptedAt(
  lookup: Lookup,
  startsAt: Date,
  attendee: string | undefined,
): Promise<boolean> {
  if (!attendee) return false;
  const theirs = await calendarMentions(lookup, attendee);
  const same = theirs.filter((one) => one.start.getTime() === startsAt.getTime());
  return adoptMentions(lookup, same);
}

const attendeeOf = (
  deps: RescheduleJobDeps,
  target: RescheduleTarget,
  { decision, loaded }: { decision: Decision; loaded: Loaded },
) =>
  bookedFor({
    name: decision.attendee,
    writer: loaded.contactName,
    lines: loaded.lines,
    health: deps.health?.(target),
  });

const BOOK_NOTICE = {
  [ChatRescheduleOutcome.moved]: NotifyReason.chatBooked,
  [ChatRescheduleOutcome.undone]: NotifyReason.chatBooked,
  [ChatRescheduleOutcome.failed]: NotifyReason.chatBookFailed,
} satisfies Record<ChatRescheduleOutcome, NotifyReason>;

const listed = (mention: Mention) => ({
  id: mention.eventId,
  startsAt: mention.start,
  serviceName: CALENDAR_VISIT,
});

/** The event becomes the person's appointment (H-230), so the move takes the event along. */
async function adopted(
  lookup: Parameters<typeof adoptMentions>[0],
  mention: Mention,
): Promise<string | undefined> {
  await adoptMentions(lookup, [mention]);
  const found = await lookup.db.withTenant(lookup.tenantId, (tx) =>
    tx.appointment.findFirst({
      where: { googleEventId: mention.eventId, status: { in: LIVE } },
      select: { id: true },
    }),
  );
  return found?.id;
}

/** What the code accepts of the model's answer; `appointmentId` null books a new visit. */
export interface Change {
  appointmentId: string | null;
  startsAt: Date;
}

/** The code's checks on the model's answer: a listed appointment, a new future time, not tried. */
export function acceptable(decision: Decision, loaded: Omit<Loaded, 'contactName'>): Change | null {
  if (!decision.agreed) return null;
  const startsAt = decidedStart(decision, loaded.timezone);
  if (!startsAt) return null;
  const time = startsAt.getTime();
  if (time <= loaded.now.getTime() || loaded.tried.has(time)) return null;
  if (loaded.appointments.length === 0) return { appointmentId: null, startsAt };
  const appointment = loaded.appointments.find((one) => one.id === decision.appointmentId);
  if (!appointment || time === appointment.startsAt.getTime()) return null;
  return { appointmentId: appointment.id, startsAt };
}
