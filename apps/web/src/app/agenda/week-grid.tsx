import { cn } from '@/lib/utils';
import { AgendaCopy as Copy } from './agenda-copy';
import { dayOf, dayTitle, minuteToTime, stripDay } from './agenda-dates';
import type { AgendaView } from './agenda-api';
import { isUnmarkedPast } from './appointment-row';
import type { BookingTarget } from './booking-form';
import { DayColumn, HOUR_PX, type Entry } from './week-grid-column';
import { clipToDay, hourRange, placeLanes } from './week-grid-model';
import { WaitlistSection } from './waitlist-section';

const MINUTES_PER_HOUR = 60;
const LABEL_OFFSET_PX = 2;
const COLUMNS = 'grid grid-cols-[3rem_repeat(7,minmax(0,1fr))]';

interface WeekGridProps {
  agenda: AgendaView;
  days: readonly string[];
  onNew: (target: BookingTarget) => void;
  /** Opens one day as a list, where attendance, remarcar and cancelar live. */
  onDay: (day: string) => void;
  names?: ReadonlyMap<string, string> | undefined;
}

/** One day's blocks: appointments and Google busy times in lanes, time offs behind them. */
function columnOf(agenda: AgendaView, day: string) {
  const { timezone } = agenda;
  const entries: Entry[] = [
    ...agenda.appointments.map((item) => ({ busy: false as const, item })),
    ...(agenda.googleBusy ?? []).map((item) => ({ busy: true as const, item })),
  ];
  const timed = entries.flatMap((item) => {
    const clip = clipToDay(item.item, day, timezone);
    return clip ? [{ item, ...clip }] : [];
  });
  const offs = agenda.timeOffs.flatMap((off) => {
    const clip = clipToDay(off, day, timezone);
    return clip ? [{ off, ...clip }] : [];
  });
  const toMark = agenda.appointments.filter(
    (item) => dayOf(item.startsAt, timezone) === day && isUnmarkedPast(item),
  ).length;
  return { day, placed: placeLanes(timed), offs, toMark };
}

/**
 * Spec 10, "Agenda" (owner, 02/12/2026): on the computer the week is a grid of hours, seven
 * columns, each appointment a block at its time. A block or a day's header opens that day as a
 * list; an empty spot of a column opens a new booking on that day.
 */
export function WeekGrid({ agenda, days, onNew, onDay, names }: Readonly<WeekGridProps>) {
  const columns = days.map((day) => columnOf(agenda, day));
  const range = hourRange(columns.flatMap((column) => column.placed));
  const today = dayOf(new Date().toISOString(), agenda.timezone);
  return (
    <div className="grid gap-6">
      <section aria-label={Copy.weekGrid} className="panel">
        <div className={cn(COLUMNS, 'border-b')}>
          <span />
          {columns.map((column) => (
            <DayHeader
              key={column.day}
              day={column.day}
              today={column.day === today}
              toMark={column.toMark}
              onDay={onDay}
            />
          ))}
        </div>
        <div className={COLUMNS}>
          <HourGutter first={range.first} last={range.last} />
          {columns.map((column) => (
            <DayColumn
              key={column.day}
              {...column}
              range={range}
              today={column.day === today}
              timezone={agenda.timezone}
              onNew={onNew}
              onDay={onDay}
              names={names}
            />
          ))}
        </div>
      </section>
      <WaitlistSection items={agenda.waitlist} timezone={agenda.timezone} compact />
    </div>
  );
}

interface HeaderProps {
  day: string;
  today: boolean;
  toMark: number;
  onDay: (day: string) => void;
}

/** Weekday and date (today in a filled circle) and, when some wait, "N a marcar". */
function DayHeader({ day, today, toMark, onDay }: Readonly<HeaderProps>) {
  const { weekday, date } = stripDay(day);
  return (
    <button
      type="button"
      aria-label={Copy.openDay(dayTitle(day))}
      onClick={() => {
        onDay(day);
      }}
      className="grid justify-items-center gap-1 border-l px-1 py-3 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <span className="text-xs font-medium text-muted-foreground uppercase">{weekday}</span>
      <span
        className={cn(
          'grid size-9 place-items-center rounded-full text-lg font-semibold tabular-nums',
          today && 'bg-primary text-primary-foreground',
        )}
      >
        {date}
      </span>
      <span className="h-4 text-xs font-medium text-attention">
        {toMark > 0 && Copy.toMark(toMark)}
      </span>
    </button>
  );
}

/** The hour labels, each under its line. */
function HourGutter({ first, last }: Readonly<{ first: number; last: number }>) {
  const hours = Array.from({ length: last - first }, (_, index) => first + index);
  return (
    <div aria-hidden="true" className="relative" style={{ height: hours.length * HOUR_PX }}>
      {hours.map((hour, index) => (
        <span
          key={hour}
          className="absolute right-2 text-[11px] text-muted-foreground tabular-nums"
          style={{ top: index * HOUR_PX + LABEL_OFFSET_PX }}
        >
          {minuteToTime(hour * MINUTES_PER_HOUR)}
        </span>
      ))}
    </div>
  );
}
