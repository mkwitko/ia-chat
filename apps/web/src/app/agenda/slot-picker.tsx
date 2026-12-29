import { LoadError } from '../inbox/query-states';
import { Button } from '@/components/ui/button';
import { LoadingFrame, Skeleton } from '@/components/ui/skeleton';
import { BookingCopy as Copy } from './agenda-copy';
import { compactDayTitle, timeLabel } from './agenda-dates';
import type { Slot } from './agenda-api';
import { useSlots, type SlotsOf } from './slots-api';
import { groupByPeriod } from './booking-model';
import { ofProfessional } from './day-strip';
import { Initials } from './professional-controls';

type SlotKey = Pick<Slot, 'startsAt' | 'professionalId'>;

interface SlotPickerProps extends SlotsOf {
  professionalId?: string | undefined;
  timezone: string;
  value: SlotKey | null;
  onChange: (slot: Slot) => void;
  /** The next day with free slots, offered when this one has none. */
  nextDay?: string | undefined;
  onDay?: ((day: string) => void) | undefined;
}

const SKELETON_SLOTS = 6;
const same = (a: SlotKey | null, b: Slot) =>
  a?.startsAt === b.startsAt && a.professionalId === b.professionalId;

/** The free slots of the day (same `availableSlots` the assistant uses) in Manhã / Tarde / Noite. */
export function SlotPicker(props: Readonly<SlotPickerProps>) {
  const { day, serviceId, moving, professionalId, timezone, nextDay, onDay } = props;
  const slots = useSlots({ day, serviceId, moving });
  if (slots.isError)
    return <LoadError message={Copy.slotsFailed} onRetry={() => void slots.refetch()} />;
  if (!slots.data) return <SlotsSkeleton />;
  const list = ofProfessional(slots.data.slots, professionalId);
  if (list.length === 0) return <EmptyDay nextDay={nextDay} onDay={onDay} />;
  const named = new Set(list.map((slot) => slot.professionalId)).size > 1;
  return (
    <div className="grid gap-4">
      {groupByPeriod(list, timezone).map((group) => (
        <div key={group.period} className="grid gap-2">
          <p className="text-sm text-muted-foreground">{Copy.periods[group.period]}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
            {group.slots.map((slot) => (
              <SlotButton
                key={`${slot.startsAt}-${slot.professionalId}`}
                {...props}
                {...{ slot, named }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SlotButton({
  slot,
  named,
  timezone,
  value,
  onChange,
}: Readonly<SlotPickerProps & { slot: Slot; named: boolean }>) {
  const time = timeLabel(slot.startsAt, timezone);
  return (
    <Button
      type="button"
      size="lg"
      variant={same(value, slot) ? 'default' : 'outline'}
      aria-pressed={same(value, slot)}
      aria-label={named ? `${time} ${slot.professionalName}` : undefined}
      className="h-12 text-base tabular-nums"
      onClick={() => {
        onChange(slot);
      }}
    >
      {time}
      {named && <Initials name={slot.professionalName} />}
    </Button>
  );
}

function EmptyDay({ nextDay, onDay }: Readonly<Pick<SlotPickerProps, 'nextDay' | 'onDay'>>) {
  return (
    <div className="grid justify-items-center gap-3 rounded-xl bg-muted/50 px-4 py-6 text-center">
      <p className="text-sm">{Copy.noSlots}</p>
      {nextDay && onDay && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            onDay(nextDay);
          }}
        >
          {Copy.goToDay(compactDayTitle(nextDay))}
        </Button>
      )}
    </div>
  );
}

export function SlotsSkeleton() {
  return (
    <LoadingFrame className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
      {Array.from({ length: SKELETON_SLOTS }, (_, index) => (
        <Skeleton key={index} className="h-12 rounded-lg" />
      ))}
    </LoadingFrame>
  );
}
