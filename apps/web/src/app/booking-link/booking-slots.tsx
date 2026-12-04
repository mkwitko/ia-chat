import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadError } from '../inbox/query-states';
import type { Slot } from '../agenda/agenda-api';
import { addDaysIso, dayOf, timeLabel } from '../agenda/agenda-dates';
import { BookingCopy } from '../agenda/agenda-copy';
import { STRIP_DAYS, firstDayWithSlots, groupByPeriod } from '../agenda/booking-model';
import { DayStrip } from '../agenda/day-strip';
import { SlotsSkeleton } from '../agenda/slot-picker';
import { PublicBookingCopy as Copy } from './booking-copy';
import { useLinkSlots } from './booking-link-api';

// H-83: the 14-day strip and the day's slots, in the same Manhã / Tarde / Noite as the panel.
// One request brings the whole window (the API computes it like /api/agenda/slots).

interface SlotsProps {
  token: string;
  serviceId: string;
  timezone: string;
  value: Slot | null;
  onChange: (slot: Slot) => void;
}

const same = (a: Slot | null, b: Slot) =>
  a?.startsAt === b.startsAt && a.professionalId === b.professionalId;

function byDay(slots: readonly Slot[], timezone: string) {
  const today = dayOf(new Date().toISOString(), timezone);
  const days = Array.from({ length: STRIP_DAYS }, (_, index) => addDaysIso(today, index));
  const grouped = new Map(days.map((day) => [day, [] as Slot[]]));
  for (const slot of slots) {
    // Two professionals free at the same time are one choice for the client.
    const list = grouped.get(dayOf(slot.startsAt, timezone));
    if (list && !list.some((one) => one.startsAt === slot.startsAt)) list.push(slot);
  }
  return { days, grouped, counts: new Map(days.map((day) => [day, grouped.get(day)?.length])) };
}

export function LinkSlots(props: Readonly<SlotsProps>) {
  const { token, serviceId, timezone } = props;
  const query = useLinkSlots(token, serviceId);
  const [picked, setPicked] = useState<string>();
  if (query.isError)
    return <LoadError message={Copy.slotsFailed} onRetry={() => void query.refetch()} />;
  if (!query.data) return <SlotsSkeleton />;
  const { days, grouped, counts } = byDay(query.data.slots, timezone);
  const day = picked ?? firstDayWithSlots(days, counts, days[0] ?? '');
  if (!day) return <p className="text-center text-sm">{Copy.noDays}</p>;
  const list = grouped.get(day) ?? [];
  return (
    <div className="grid gap-4">
      <DayStrip days={days} counts={counts} value={day} onPick={setPicked} />
      {list.length === 0 && <p className="text-center text-sm">{Copy.noSlots}</p>}
      {groupByPeriod(list, timezone).map((group) => (
        <div key={group.period} className="grid gap-2">
          <p className="text-sm text-muted-foreground">{BookingCopy.periods[group.period]}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {group.slots.map((slot) => (
              <Button
                key={`${slot.startsAt}-${slot.professionalId}`}
                type="button"
                size="lg"
                variant={same(props.value, slot) ? 'default' : 'outline'}
                aria-pressed={same(props.value, slot)}
                className="h-12 text-base tabular-nums"
                onClick={() => {
                  props.onChange(slot);
                }}
              >
                {timeLabel(slot.startsAt, timezone)}
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
