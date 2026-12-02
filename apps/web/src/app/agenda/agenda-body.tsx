import { Button } from '@/components/ui/button';
import { EmptyState } from '../screens/empty-state';
import { EmptyArt } from '../screens/empty-art';
import { AgendaCopy as Copy } from './agenda-copy';
import { addDaysIso, dayOf, dayTitle, lastDayOf } from './agenda-dates';
import type { AgendaView, GoogleBusyItem } from './agenda-api';
import { GoogleBusyRow } from './google-busy';
import { MarkAll } from '../home/to-mark-section';
import { AppointmentRow, isUnmarkedPast } from './appointment-row';
import { BookingKind, type BookingTarget } from './booking-form';
import { TimeOffNote } from './time-off-note';
import { WaitlistSection } from './waitlist-section';
import { WeekGrid } from './week-grid';

interface BodyProps {
  agenda: AgendaView;
  days: number;
  onNew: (target: BookingTarget) => void;
  /** Professional names by id, when the agenda shows more than one professional. */
  names?: ReadonlyMap<string, string> | undefined;
  /** Opens one day of the week as a list (the computer's week grid). */
  onDay?: (day: string) => void;
}

/** One section per day; a single day shows the "empty" state with the next step (RN-53). */
export function AgendaBody({ agenda, days, onNew, names, onDay }: Readonly<BodyProps>) {
  const sections = Array.from({ length: days }, (_, index) => addDaysIso(agenda.from, index));
  if (days > 1 && onDay)
    return <WeekGrid agenda={agenda} days={sections} onNew={onNew} onDay={onDay} names={names} />;
  const lists = [agenda.appointments, agenda.timeOffs, agenda.waitlist, agenda.googleBusy ?? []];
  const nothing = lists.every((list) => list.length === 0);
  if (days === 1 && nothing)
    return (
      <EmptyState
        {...Copy.emptyDay}
        art={EmptyArt.agenda}
        action={
          <Button
            variant="outline"
            onClick={() => {
              onNew({ kind: BookingKind.new, day: agenda.from });
            }}
          >
            {Copy.newBooking}
          </Button>
        }
        preview={<GhostDay />}
      />
    );
  return <DaySection day={agenda.from} agenda={agenda} onNew={onNew} names={names} />;
}

export const covers = (
  span: { startsAt: string; endsAt: string },
  day: string,
  timezone: string,
): boolean => dayOf(span.startsAt, timezone) <= day && day <= lastDayOf(span.endsAt, timezone);

interface DayProps extends Omit<BodyProps, 'days' | 'onDay'> {
  day: string;
}

function DaySection({ day, agenda, onNew, names }: Readonly<DayProps>) {
  const { timezone } = agenda;
  const items = agenda.appointments.filter((item) => dayOf(item.startsAt, timezone) === day);
  const busy = (agenda.googleBusy ?? []).filter((item) => covers(item, day, timezone));
  const offs = agenda.timeOffs.filter((off) => covers(off, day, timezone));
  const waiting = agenda.waitlist.filter((item) =>
    covers({ startsAt: item.windowStart, endsAt: item.windowEnd }, day, timezone),
  );
  return (
    <section aria-label={dayTitle(day)} className="grid min-w-0 content-start gap-2 *:min-w-0">
      {offs.map((off) => (
        <TimeOffNote key={off.id} off={off} timezone={timezone} />
      ))}
      {items.length + busy.length === 0 && waiting.length > 0 && (
        <p className="mx-4 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground md:mx-0">
          {Copy.emptyWeek}
        </p>
      )}
      <DayList items={items} busy={busy} agenda={agenda} onMove={onNew} names={names} />
      <WaitlistSection items={waiting} timezone={timezone} compact={false} />
    </section>
  );
}

interface ListProps {
  items: AgendaView['appointments'];
  busy: GoogleBusyItem[];
  agenda: AgendaView;
  onMove: BodyProps['onNew'];
  names: BodyProps['names'];
}

function DayList({ items, busy, agenda, onMove, names }: Readonly<ListProps>) {
  const past = items.filter((item) => isUnmarkedPast(item));
  if (items.length + busy.length === 0) return null;
  // Google's busy blocks sit among the appointments, in time order.
  const rows = [
    ...items.map((item) => ({ item, busy: false as const })),
    ...busy.map((item) => ({ item, busy: true as const })),
  ].sort((a, b) => Date.parse(a.item.startsAt) - Date.parse(b.item.startsAt));
  return (
    <ul className="divide-y panel">
      {rows.map((row) =>
        row.busy ? (
          <GoogleBusyRow
            key={`busy-${row.item.professionalId}-${row.item.startsAt}`}
            item={row.item}
            timezone={agenda.timezone}
            professional={names?.get(row.item.professionalId)}
          />
        ) : (
          <AppointmentRow
            key={row.item.id}
            item={row.item}
            timezone={agenda.timezone}
            onMove={onMove}
            professional={names?.get(row.item.professionalId)}
          />
        ),
      )}
      {past.length > 1 && <MarkAll items={past} />}
    </ul>
  );
}

const GHOST_HOURS = ['08:00', '10:00', '12:00', '14:00', '16:00'] as const;

/** Empty day: the hours of the day, faint, where the bookings will land. */
function GhostDay() {
  return (
    <ol className="rounded-xl border border-dashed">
      {GHOST_HOURS.map((hour) => (
        <li
          key={hour}
          className="flex items-center gap-4 border-b border-dashed px-4 py-3 text-xs text-muted-foreground tabular-nums last:border-0"
        >
          <span className="w-10">{hour}</span>
          <span className="h-2 flex-1 rounded-full bg-muted" />
        </li>
      ))}
    </ol>
  );
}
