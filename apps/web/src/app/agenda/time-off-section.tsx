import { CalendarOff } from 'lucide-react';
import { toast } from 'sonner';
import { RevealItem } from '@/components/ui/reveal';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { AddButton } from '../setup/add-button';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import { NEW_ITEM, useEditing } from '../setup/use-editing';
import { AvailabilityCopy as Copy } from './agenda-copy';
import { lastDayOf, shortDay } from './agenda-dates';
import {
  TimeOffKind,
  useCreateTimeOff,
  useRemoveTimeOff,
  useTimeOffs,
  type TimeOffItem,
} from './agenda-api';
import { TimeOffForm } from './time-off-form';
import { Button } from '@/components/ui/button';
import { commitOrRestore, useLeaving } from '@/components/ui/undo';

interface SectionProps {
  timezone: string;
  /** The heading and intro; off where the page title already says it. */
  titled?: boolean;
  /** Whose blocks and vacations; absent: the first professional's. */
  professionalId?: string | undefined;
}

/** RF-41 and RF-14: upcoming blocks and vacations, with the form to add one. */
export function TimeOffSection({
  timezone,
  professionalId,
  titled = true,
}: Readonly<SectionProps>) {
  const offs = useTimeOffs(professionalId);
  return (
    <section className="grid gap-3">
      {titled && <h2 className="text-lg">{Copy.offHeading}</h2>}
      {titled && <p className="text-sm text-muted-foreground">{Copy.offIntro}</p>}
      {offs.isPending && <ListSkeleton />}
      {offs.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void offs.refetch()} />
      )}
      {offs.data && (
        <TimeOffList
          timeOffs={offs.data.timeOffs}
          timezone={timezone}
          professionalId={professionalId}
        />
      )}
    </section>
  );
}

function TimeOffEmpty() {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card md:p-6">
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <CalendarOff className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-muted-foreground">{Copy.offEmpty}</p>
    </div>
  );
}

function TimeOffRows({
  timeOffs,
  timezone,
}: Readonly<{ timeOffs: TimeOffItem[]; timezone: string }>) {
  if (timeOffs.length === 0) return null;
  return (
    <ul className="grid gap-3">
      {timeOffs.map((off, index) => (
        <TimeOffRow key={off.id} off={off} timezone={timezone} index={index} />
      ))}
    </ul>
  );
}

function TimeOffList({
  timeOffs,
  timezone,
  professionalId,
}: Readonly<SectionProps & { timeOffs: TimeOffItem[] }>) {
  const edit = useEditing();
  const create = useCreateTimeOff(professionalId);
  return (
    <div className="grid gap-3">
      {timeOffs.length === 0 && edit.editing !== NEW_ITEM && <TimeOffEmpty />}
      <TimeOffRows timeOffs={timeOffs} timezone={timezone} />
      {edit.editing === NEW_ITEM ? (
        <TimeOffForm
          pending={create.isPending}
          onCancel={edit.close}
          onSubmit={(body) => {
            create.mutate(body, {
              ...edit.done,
              onSuccess: (result) => {
                edit.done.onSuccess();
                warnConflicts(result);
              },
            });
          }}
        />
      ) : (
        <AddButton
          label={Copy.addOff}
          onClick={() => {
            edit.open(NEW_ITEM);
          }}
        />
      )}
    </div>
  );
}

function warnConflicts(result: unknown) {
  const count = (result as { conflicts?: number } | undefined)?.conflicts ?? 0;
  if (count > 0) toast.warning(Copy.conflicts(count));
}

function TimeOffText({ off, timezone }: Readonly<{ off: TimeOffItem; timezone: string }>) {
  const first = shortDay(
    new Date(off.startsAt).toLocaleDateString('sv-SE', { timeZone: timezone }),
  );
  const kind = off.kind === TimeOffKind.vacation ? Copy.kindVacation : Copy.kindBlock;
  return (
    <div className="min-w-0 flex-1">
      <p className="font-semibold">{kind}</p>
      <p className="text-sm text-muted-foreground">
        {Copy.range(first, shortDay(lastDayOf(off.endsAt, timezone)))}
        {off.reason && ` · ${off.reason}`}
      </p>
    </div>
  );
}

function TimeOffRow({
  off,
  timezone,
  index,
}: Readonly<{ off: TimeOffItem; timezone: string; index: number }>) {
  const remove = useRemoveTimeOff();
  const { gone, leave } = useLeaving();
  if (gone) return null;
  return (
    <RevealItem
      index={index}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-card p-4 shadow-card"
    >
      <TimeOffText off={off} timezone={timezone} />
      <Button
        variant="ghost"
        className="text-danger"
        pending={remove.isPending}
        onClick={() => {
          leave({
            message: Copy.removed,
            commit: (restore) => {
              commitOrRestore(() => remove.mutateAsync(off.id), restore, feedback.onError);
            },
          });
        }}
      >
        {CommonCopy.remove}
      </Button>
    </RevealItem>
  );
}
