import { useQueries } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { BookingCopy as Copy } from './agenda-copy';
import type { Slot } from './agenda-api';
import { slotsQuery, type SlotsOf } from './slots-api';
import { dayTitle, stripDay } from './agenda-dates';
import type { DayCounts } from './booking-model';

/** Only this professional's slots (the Agenda filter, or a move); else everyone's. */
export const ofProfessional = (slots: readonly Slot[], professionalId?: string) =>
  slots.filter((slot) => !professionalId || slot.professionalId === professionalId);

/**
 * Free slots per day of the strip (one request a day, cached with the slot list).
 * A day that failed counts as none, so it never blocks the default day.
 */
export function useDayCounts(
  days: readonly string[],
  { professionalId, ...of }: Omit<SlotsOf, 'day'> & { professionalId?: string | undefined },
): DayCounts {
  const results = useQueries({ queries: days.map((day) => slotsQuery({ day, ...of })) });
  return new Map(
    days.map((day, index) => {
      const result = results[index];
      if (result?.isError) return [day, 0];
      const slots = result?.data?.slots;
      return [day, slots ? ofProfessional(slots, professionalId).length : undefined];
    }),
  );
}

interface StripProps {
  days: readonly string[];
  counts: DayCounts;
  value: string | undefined;
  onPick: (day: string) => void;
}

/** The next 14 days, each with its free slots; closed or full days are greyed and can't be picked. */
export function DayStrip({ days, counts, value, onPick }: Readonly<StripProps>) {
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-2 text-sm font-semibold">{Copy.day}</legend>
      <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
        {days.map((day) => (
          <DayButton
            key={day}
            day={day}
            count={counts.get(day)}
            on={day === value}
            onPick={onPick}
          />
        ))}
      </div>
    </fieldset>
  );
}

interface DayProps {
  day: string;
  count: number | undefined;
  on: boolean;
  onPick: (day: string) => void;
}

function DayButton({ day, count, on, onPick }: Readonly<DayProps>) {
  const { weekday, date } = stripDay(day);
  const closed = count === 0;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={count === undefined ? dayTitle(day) : Copy.dayFree(dayTitle(day), count)}
      disabled={count === undefined || closed}
      onClick={() => {
        onPick(day);
      }}
      className={cn(
        'grid min-h-20 min-w-16 shrink-0 snap-start place-items-center gap-0.5 rounded-xl border px-2 py-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        on
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-input bg-card hover:bg-muted',
        closed && 'border-transparent bg-muted/50 text-muted-foreground opacity-60',
      )}
    >
      <span className="capitalize">{weekday}</span>
      <span className="text-lg leading-6 font-semibold tabular-nums">{date}</span>
      <FreeMark count={count} />
    </button>
  );
}

function FreeMark({ count }: Readonly<{ count: number | undefined }>) {
  if (count === undefined) return <Skeleton className="h-3 w-10" />;
  if (count === 0) return <span className="h-4" aria-hidden="true" />;
  return (
    <span aria-hidden="true" className="leading-4 tabular-nums">
      {Copy.freeShort(count)}
    </span>
  );
}
