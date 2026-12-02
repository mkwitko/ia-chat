import { AvailabilityCopy as Copy } from './agenda-copy';
import { timeToMinute } from './agenda-dates';
import type { RuleWindow } from './agenda-api';
import { WEEK_ORDER } from './rules-model';

// Owner, 02/12/2026 ("melhorar tela de horários"): the week at a glance before any field, one bar
// per day with the open hours in jade. It follows the edits, so the draft is seen as it is made.

const MINUTES_PER_HOUR = 60;
const PERCENT = 100;
/** The track always shows at least 7h to 20h, widened to fit any window. */
const TRACK = { first: 7, last: 20 } as const;
const TICKS_EVERY = 3;
const MINUTE_DIGITS = 2;

function trackOf(rules: readonly RuleWindow[]) {
  const starts = rules.map((rule) => Math.floor(timeToMinute(rule.start) / MINUTES_PER_HOUR));
  const ends = rules.map((rule) => Math.ceil(timeToMinute(rule.end) / MINUTES_PER_HOUR));
  return { first: Math.min(TRACK.first, ...starts), last: Math.max(TRACK.last, ...ends) };
}

const hourText = (minute: number) => {
  const hours = Math.floor(minute / MINUTES_PER_HOUR);
  const rest = minute % MINUTES_PER_HOUR;
  return rest === 0
    ? `${String(hours)}h`
    : `${String(hours)}h${String(rest).padStart(MINUTE_DIGITS, '0')}`;
};

/** "9h–12h, 14h–18h", or "Não atende". */
function dayText(windows: readonly RuleWindow[]): string {
  if (windows.length === 0) return Copy.closed;
  return windows
    .map((rule) => `${hourText(timeToMinute(rule.start))}–${hourText(timeToMinute(rule.end))}`)
    .join(', ');
}

type At = (minute: number) => number;

export function WeekPreview({ rules }: Readonly<{ rules: readonly RuleWindow[] }>) {
  const track = trackOf(rules);
  const span = (track.last - track.first) * MINUTES_PER_HOUR;
  const at: At = (minute) => ((minute - track.first * MINUTES_PER_HOUR) / span) * PERCENT;
  return (
    <figure className="grid gap-3">
      <figcaption className="font-semibold">{Copy.weekTitle}</figcaption>
      <ul className="grid gap-2">
        {WEEK_ORDER.map((weekday) => (
          <DayBar
            key={weekday}
            weekday={weekday}
            at={at}
            windows={rules
              .filter((rule) => rule.weekday === weekday)
              .toSorted((a, b) => timeToMinute(a.start) - timeToMinute(b.start))}
          />
        ))}
      </ul>
      <Ticks first={track.first} last={track.last} at={at} />
    </figure>
  );
}

interface DayProps {
  weekday: number;
  windows: readonly RuleWindow[];
  at: At;
}

function DayBar({ weekday, windows, at }: Readonly<DayProps>) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[2.75rem_minmax(0,1fr)_9rem]">
      <span className="text-sm font-medium">{Copy.weekdaysShort[weekday]}</span>
      <span aria-hidden="true" className="relative h-3 rounded-full bg-muted">
        {windows.map((rule) => {
          const left = at(timeToMinute(rule.start));
          const width = Math.max(at(timeToMinute(rule.end)) - left, 0);
          return (
            <span
              key={`${rule.start}-${rule.end}`}
              className="absolute inset-y-0 rounded-full bg-jade"
              style={{ left: `${String(left)}%`, width: `${String(width)}%` }}
            />
          );
        })}
      </span>
      <span className="col-start-2 text-sm text-muted-foreground tabular-nums sm:col-start-auto">
        {dayText(windows)}
      </span>
    </li>
  );
}

/** Hour marks under the bars, every three hours. */
function Ticks({ first, last, at }: Readonly<{ first: number; last: number; at: At }>) {
  const hours = Array.from(
    { length: Math.floor((last - first) / TICKS_EVERY) + 1 },
    (_, index) => first + index * TICKS_EVERY,
  );
  return (
    <div
      aria-hidden="true"
      className="relative ml-[3.5rem] h-4 text-xs text-muted-foreground tabular-nums sm:mr-[9.75rem]"
    >
      {hours.map((hour) => (
        <span
          key={hour}
          className="absolute -translate-x-1/2"
          style={{ left: `${String(at(hour * MINUTES_PER_HOUR))}%` }}
        >
          {`${String(hour)}h`}
        </span>
      ))}
    </div>
  );
}
