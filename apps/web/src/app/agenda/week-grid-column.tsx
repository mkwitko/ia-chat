import type { CSSProperties } from 'react';
import { CloudOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AgendaCopy as Copy } from './agenda-copy';
import { dayTitle, timeLabel } from './agenda-dates';
import {
  CalendarSync,
  CreatedBy,
  TimeOffKind,
  type AppointmentItem,
  type GoogleBusyItem,
  type TimeOffItem,
} from './agenda-api';
import { isUnmarkedPast } from './appointment-row';
import { BookingKind, type BookingTarget } from './booking-form';
import { initialsOf } from './professional-api';
import { minuteOf, type Placed } from './week-grid-model';

export const HOUR_PX = 64;
const MINUTES_PER_HOUR = 60;
/** A short appointment still shows its time and name. */
const MIN_BLOCK_PX = 22;
const GAP_PX = 1;
const EDGES = 2;
const FULL = 100;
/** Below this a block shows one line (time and name), so its text is never cut in half. */
const THREE_LINES_PX = 48;

export type Entry = { busy: false; item: AppointmentItem } | { busy: true; item: GoogleBusyItem };

interface Range {
  first: number;
  last: number;
}

interface ColumnProps {
  day: string;
  placed: Placed<Entry>[];
  offs: { off: TimeOffItem; start: number; end: number }[];
  range: Range;
  today: boolean;
  timezone: string;
  onNew: (target: BookingTarget) => void;
  onDay: (day: string) => void;
  names?: ReadonlyMap<string, string> | undefined;
}

/** Top and height of a span inside the visible hours, in pixels. */
function boxOf(span: { start: number; end: number }, range: Range) {
  const from = range.first * MINUTES_PER_HOUR;
  const to = range.last * MINUTES_PER_HOUR;
  const start = Math.max(span.start, from);
  const end = Math.min(span.end, to);
  const top = ((start - from) / MINUTES_PER_HOUR) * HOUR_PX;
  const height = Math.max(((end - start) / MINUTES_PER_HOUR) * HOUR_PX, MIN_BLOCK_PX);
  return { top: top + GAP_PX, height: height - EDGES * GAP_PX };
}

function laneStyle(one: Placed<Entry>, range: Range) {
  const width = FULL / one.lanes;
  return { ...boxOf(one, range), left: `${String(one.lane * width)}%`, width: `${String(width)}%` };
}

/** One day: hour lines, a press anywhere free to book, time offs hatched, blocks on top. */
export function DayColumn(props: Readonly<ColumnProps>) {
  const { day, placed, offs, range, today, timezone, onNew, onDay, names } = props;
  const height = (range.last - range.first) * HOUR_PX;
  const lines = `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${String(HOUR_PX)}px)`;
  return (
    <div
      className={cn('relative border-l', today && 'bg-muted/40')}
      style={{ height, backgroundImage: lines }}
    >
      <button
        type="button"
        aria-label={Copy.bookOn(dayTitle(day))}
        onClick={() => {
          onNew({ kind: BookingKind.new, day });
        }}
        className="absolute inset-0 transition-colors hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      />
      {offs.map(({ off, start, end }) => (
        <OffBlock key={off.id} off={off} style={boxOf({ start, end }, range)} />
      ))}
      {placed.map((one) => (
        <PlacedBlock
          key={keyOf(one.item)}
          {...{ one, range, timezone, names }}
          onOpen={() => {
            onDay(day);
          }}
        />
      ))}
      {today && <NowLine range={range} timezone={timezone} />}
    </div>
  );
}

interface PlacedProps {
  one: Placed<Entry>;
  range: Range;
  timezone: string;
  names: ReadonlyMap<string, string> | undefined;
  onOpen: () => void;
}

function PlacedBlock({ one, range, timezone, names, onOpen }: Readonly<PlacedProps>) {
  const style = laneStyle(one, range);
  return (
    <div className="absolute z-10 px-0.5" style={style}>
      {one.item.busy ? (
        <BusyBlock title={one.item.item.title} />
      ) : (
        <AppointmentBlock
          item={one.item.item}
          compact={style.height < THREE_LINES_PX}
          timezone={timezone}
          professional={names?.get(one.item.item.professionalId)}
          onOpen={onOpen}
        />
      )}
    </div>
  );
}

const keyOf = (entry: Entry) =>
  entry.busy ? `busy-${entry.item.professionalId}-${entry.item.startsAt}` : entry.item.id;

/** Jade only for what the assistant booked (DESIGN.md); amber while attendance waits. */
function toneOf(item: AppointmentItem): string {
  if (isUnmarkedPast(item)) return 'bg-attention-soft ring-1 ring-attention ring-inset';
  if (item.createdBy === CreatedBy.ai) return 'bg-jade-soft text-jade-ink';
  return 'bg-secondary text-secondary-foreground';
}

interface BlockProps {
  item: AppointmentItem;
  /** Too short for three lines: time and name on one. */
  compact: boolean;
  timezone: string;
  professional: string | undefined;
  onOpen: () => void;
}

function AppointmentBlock(props: Readonly<BlockProps>) {
  const { item, compact, timezone, professional, onOpen } = props;
  const time = timeLabel(item.startsAt, timezone);
  const name = item.patientName ?? Copy.noPatient;
  const unsynced = item.calendarSync === CalendarSync.failed;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={[time, name, item.serviceName, unsynced && Copy.notSynced].filter(Boolean).join(' · ')}
      className={cn(
        'grid h-full w-full content-start overflow-hidden rounded-lg px-1.5 py-1 text-left text-xs leading-tight transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
        toneOf(item),
      )}
    >
      <span className="flex items-center gap-1 truncate font-semibold tabular-nums">
        {time}
        {professional && ` · ${initialsOf(professional)}`}
        {unsynced && (
          <CloudOff aria-label={Copy.notSynced} className="size-3 shrink-0 text-danger" />
        )}
        {compact && <span className="truncate font-medium">{name}</span>}
      </span>
      {!compact && <span className="truncate font-medium">{name}</span>}
      {!compact && <span className="truncate opacity-75">{item.serviceName}</span>}
    </button>
  );
}

/** Dashed: Google's time, titled by its events (owner, 02/12/2026) or "Ocupado". */
function BusyBlock({ title }: Readonly<{ title: string | null | undefined }>) {
  return (
    <div
      title={title ?? Copy.busyShort}
      className="h-full overflow-hidden rounded-lg border border-dashed bg-card px-1.5 py-1 text-xs leading-tight text-muted-foreground"
    >
      <span className="line-clamp-3">{title ?? Copy.busyShort}</span>
    </div>
  );
}

function OffBlock({ off, style }: Readonly<{ off: TimeOffItem; style: CSSProperties }>) {
  const label = off.kind === TimeOffKind.vacation ? Copy.vacation : Copy.block;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 overflow-hidden bg-[repeating-linear-gradient(135deg,var(--attention-soft)_0_6px,transparent_6px_12px)] px-1.5 py-1 text-xs font-medium"
      style={style}
    >
      {label}
      {off.reason && ` · ${off.reason}`}
    </div>
  );
}

/** Where the clock is now, across today's column. */
function NowLine({ range, timezone }: Readonly<{ range: Range; timezone: string }>) {
  const minute = minuteOf(new Date().toISOString(), timezone);
  const from = range.first * MINUTES_PER_HOUR;
  if (minute < from || minute > range.last * MINUTES_PER_HOUR) return null;
  return (
    <div
      role="presentation"
      aria-label={Copy.now}
      className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-danger"
      style={{ top: ((minute - from) / MINUTES_PER_HOUR) * HOUR_PX }}
    >
      <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
    </div>
  );
}
