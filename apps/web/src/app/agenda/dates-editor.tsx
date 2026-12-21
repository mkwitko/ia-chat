import { CalendarOff } from 'lucide-react';
import { Route } from '@/routes';
import { commitOrRestore, useLeaving } from '@/components/ui/undo';
import { ClinicCopy } from '../clinic/clinic-copy';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { RiseItem } from '../screens/rise';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import { AddDateFlow } from './add-date';
import { useAvailability, useRemoveTimeOff, useTimeOffs } from './agenda-api';
import { dayOf } from './agenda-dates';
import { DateSource, entryDays, mergeDates, type DateEntry } from './dates-model';
import { useExceptions, useSaveExceptions } from './exceptions-api';
import { ExceptionsCopy as Copy } from './exceptions-copy';
import { RemoveButton } from './exceptions-fields';
import { withoutDate, type Exceptions } from './exceptions-model';
import { TeamSwitch, useChosenProfessional } from './hours-editor';

const BACK = { to: Route.clinicHours, label: ClinicCopy.hours };

/** Horários › Datas diferentes: folgas, férias, horário diferente e sob consulta, numa lista só. */
export function DatesEditor() {
  const chooser = useChosenProfessional();
  const professionalId = chooser.chosen?.id;
  const availability = useAvailability(professionalId);
  const timeOffs = useTimeOffs(professionalId);
  const exceptions = useExceptions(professionalId);
  const queries = [availability, timeOffs, exceptions];
  const timezone = availability.data?.timezone;
  return (
    <EditorScreen title={Copy.title} intro={Copy.intro} back={BACK}>
      <TeamSwitch chooser={chooser} />
      {queries.some((one) => one.isPending) && <ListSkeleton />}
      {queries.some((one) => one.isError) && (
        <LoadError
          message={CommonCopy.loadFailed}
          onRetry={() => {
            queries.forEach((one) => void one.refetch());
          }}
        />
      )}
      {timezone && timeOffs.data && exceptions.data && (
        <Dates
          entries={mergeDates({
            timeOffs: timeOffs.data.timeOffs,
            exceptions: exceptions.data,
            timezone,
            today: dayOf(new Date().toISOString(), timezone),
          })}
          exceptions={exceptions.data}
          professionalId={professionalId}
        />
      )}
    </EditorScreen>
  );
}

interface DatesProps {
  entries: DateEntry[];
  exceptions: Exceptions;
  professionalId: string | undefined;
}

function Dates({ entries, exceptions, professionalId }: Readonly<DatesProps>) {
  return (
    <section className="grid gap-3">
      {entries.length === 0 && (
        <div className="grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card md:p-6">
          <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
            <CalendarOff className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className="text-muted-foreground">{Copy.empty}</p>
        </div>
      )}
      <ul className="grid gap-3">
        {entries.map((entry, index) => (
          <DateRow
            key={entry.key}
            entry={entry}
            index={index}
            exceptions={exceptions}
            professionalId={professionalId}
          />
        ))}
      </ul>
      <AddDateFlow exceptions={exceptions} professionalId={professionalId} />
      <p className="text-sm text-muted-foreground">{Copy.weeklyNote}</p>
    </section>
  );
}

/** A time off goes by its id; an exception date by saving the set without it. */
function useRemoveEntry(
  entry: DateEntry,
  {
    exceptions,
    professionalId,
  }: Readonly<{ exceptions: Exceptions; professionalId: string | undefined }>,
) {
  const removeOff = useRemoveTimeOff();
  const saveSet = useSaveExceptions(professionalId);
  return () =>
    entry.source === DateSource.timeOff
      ? removeOff.mutateAsync(entry.ref)
      : saveSet.mutateAsync(withoutDate(exceptions, entry.ref));
}

function DateRow({
  entry,
  index,
  exceptions,
  professionalId,
}: Readonly<{
  entry: DateEntry;
  index: number;
  exceptions: Exceptions;
  professionalId: string | undefined;
}>) {
  const remove = useRemoveEntry(entry, { exceptions, professionalId });
  const { gone, leave } = useLeaving();
  if (gone) return null;
  return (
    <RiseItem
      index={index}
      className="flex items-center justify-between gap-3 rounded-2xl bg-card p-4 shadow-card"
    >
      <div className="min-w-0">
        <p className="font-semibold">{entryDays(entry)}</p>
        <p className="text-sm text-muted-foreground">
          {entry.label}
          {entry.detail && ` · ${entry.detail}`}
        </p>
      </div>
      <RemoveButton
        label={`${Copy.remove}: ${entryDays(entry)}`}
        onClick={() => {
          leave({
            message: Copy.removed,
            commit: (restore) => {
              commitOrRestore(remove, restore, feedback.onError);
            },
          });
        }}
      />
    </RiseItem>
  );
}
