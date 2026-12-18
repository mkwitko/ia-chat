import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { ClinicCopy } from '../clinic/clinic-copy';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { feedback } from '../setup/feedback';
import { FormActions } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { dayTitle as dayLabel } from './agenda-dates';
import { AvailabilityCopy as Week } from './agenda-copy';
import { AddDate, AddHours, DateList, RemoveButton } from './exceptions-fields';
import { useExceptions, useSaveExceptions } from './exceptions-api';
import { ExceptionsCopy as Copy } from './exceptions-copy';
import {
  toggled,
  withDateHours,
  withDateOnRequest,
  withoutDate,
  type Exceptions,
} from './exceptions-model';
import { TeamSwitch, useChosenProfessional } from './hours-editor';
import { WEEK_ORDER } from './rules-model';

const BACK = { to: Route.clinicHours, label: ClinicCopy.hours };
/** Horários › Dias especiais: days on request and the hours of single dates, saved together. */
export function ExceptionsEditor() {
  const chooser = useChosenProfessional();
  const professionalId = chooser.chosen?.id;
  const saved = useExceptions(professionalId);
  return (
    <EditorScreen title={Copy.title} intro={Copy.intro} back={BACK}>
      <TeamSwitch chooser={chooser} />
      {saved.isPending && <ListSkeleton />}
      {saved.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void saved.refetch()} />
      )}
      {saved.data && (
        <Form key={professionalId} professionalId={professionalId} initial={saved.data} />
      )}
    </EditorScreen>
  );
}

function Form({
  professionalId,
  initial,
}: Readonly<{ professionalId: string | undefined; initial: Exceptions }>) {
  const [set, setSet] = useState<Exceptions>({
    weekdays: initial.weekdays,
    dates: initial.dates,
    overrides: initial.overrides,
  });
  const save = useSaveExceptions(professionalId);
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(set, { onSuccess: feedback.onSuccess, onError: feedback.onError });
      }}
    >
      <OnRequest set={set} onChange={setSet} />
      <DifferentHours set={set} onChange={setSet} />
      <FormActions pending={save.isPending} />
    </form>
  );
}

interface SectionProps {
  set: Exceptions;
  onChange: (set: Exceptions) => void;
}

function WeekdayChips({
  weekdays,
  onToggle,
}: Readonly<{ weekdays: readonly number[]; onToggle: (day: number) => void }>) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={Copy.weekdaysTitle}>
      {WEEK_ORDER.map((day) => {
        const on = weekdays.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            onClick={() => {
              onToggle(day);
            }}
            className={cn(
              'min-h-11 min-w-11 rounded-full border px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
            )}
          >
            {Week.weekdaysShort[day]}
          </button>
        );
      })}
    </div>
  );
}

function OnRequest({ set, onChange }: Readonly<SectionProps>) {
  return (
    <section className="grid gap-3 rounded-xl bg-card p-4 shadow-card">
      <h2 className="font-semibold">{Copy.onRequestTitle}</h2>
      <p className="text-sm text-muted-foreground">{Copy.onRequestHint}</p>
      <p className="text-sm font-medium">{Copy.weekdaysTitle}</p>
      <WeekdayChips
        weekdays={set.weekdays}
        onToggle={(day) => {
          onChange({ ...set, weekdays: toggled(set.weekdays, day) });
        }}
      />
      <p className="text-sm font-medium">{Copy.datesTitle}</p>
      <DateList
        dates={set.dates}
        onRemove={(date) => {
          onChange(withoutDate(set, date));
        }}
      />
      <AddDate
        onAdd={(date) => {
          onChange(withDateOnRequest(set, date));
        }}
      />
    </section>
  );
}

function DifferentHours({ set, onChange }: Readonly<SectionProps>) {
  return (
    <section className="grid gap-3 rounded-xl bg-card p-4 shadow-card">
      <h2 className="font-semibold">{Copy.hoursTitle}</h2>
      <p className="text-sm text-muted-foreground">{Copy.hoursHint}</p>
      {set.overrides.length === 0 && (
        <p className="text-sm text-muted-foreground">{Copy.noHours}</p>
      )}
      <ul className="grid gap-1">
        {set.overrides.map((one) => (
          <li key={one.date} className="flex items-center justify-between gap-2">
            <span>
              {dayLabel(one.date)}: {one.windows.map((w) => `${w.start}–${w.end}`).join(', ')}
            </span>
            <RemoveButton
              label={`${Copy.remove}: ${dayLabel(one.date)}`}
              onClick={() => {
                onChange(withoutDate(set, one.date));
              }}
            />
          </li>
        ))}
      </ul>
      <AddHours
        onAdd={(hours) => {
          onChange(withDateHours(set, hours));
        }}
      />
    </section>
  );
}
