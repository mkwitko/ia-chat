import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { feedback } from '../setup/feedback';
import { FormActions } from '../setup/fields';
import { AvailabilityCopy as Copy } from './agenda-copy';
import { useSaveRules, type RuleWindow } from './agenda-api';
import { hoursSummary } from '../clinic/clinic-model';
import { useSaveExceptions } from './exceptions-api';
import type { Exceptions } from './exceptions-model';
import {
  dayState,
  DayState,
  mondayToWorkdays,
  startingRules,
  WEEK_ORDER,
  validWindows,
  Weekday,
  type Week,
} from './rules-model';
import { WeekDayRow } from './week-day-row';

/** RF-40: the weekly hours, one row per day. Saved all at once; the API replaces the set. */
interface EditorProps {
  initial: RuleWindow[];
  /** Where given, a day can also be "Sob consulta" (the weekdays of the exceptions, spec 05). */
  exceptions?: Exceptions | undefined;
  /** The guided setup confirms and advances with one tap. */
  onSaved?: () => void;
  saveLabel?: string;
  /** Whose hours; absent: the first professional's. */
  professionalId?: string | undefined;
}

const sameDays = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((day) => b.includes(day));

/** Hours first, then (only if the sob-consulta days changed) the weekdays of the exceptions. */
function useSaveWeek({ professionalId, exceptions, onSaved }: Readonly<EditorProps>) {
  const saveRules = useSaveRules(professionalId);
  const saveExceptions = useSaveExceptions(professionalId);
  const done = {
    onSuccess: () => {
      feedback.onSuccess();
      onSaved?.();
    },
    onError: feedback.onError,
  };
  const save = (week: Week) => {
    saveRules.mutate(week.rules, {
      ...done,
      onSuccess: () => {
        if (!exceptions || sameDays(week.onRequest, exceptions.weekdays)) {
          done.onSuccess();
          return;
        }
        saveExceptions.mutate({ ...exceptions, weekdays: week.onRequest }, done);
      },
    });
  };
  return { save, pending: saveRules.isPending || saveExceptions.isPending };
}

export function RulesEditor(props: Readonly<EditorProps>) {
  const { onSaved, saveLabel, exceptions } = props;
  const [week, setWeek] = useState<Week>(() => ({
    rules: startingRules(props.initial),
    onRequest: exceptions?.weekdays ?? [],
  }));
  const { save, pending } = useSaveWeek(props);
  const valid = validWindows(week.rules);
  const savedRules = props.initial.length > 0 ? startingRules(props.initial) : props.initial;
  const changed =
    JSON.stringify(week.rules) !== JSON.stringify(savedRules) ||
    !sameDays(week.onRequest, exceptions?.weekdays ?? []);
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save(week);
      }}
    >
      <WeekList week={week} onChange={setWeek} canBeOnRequest={exceptions !== undefined} />
      {!valid && (
        <p role="alert" className="text-sm text-danger">
          {Copy.invalidWindows}
        </p>
      )}
      {changed && <Draft rules={week.rules} />}
      <FormActions
        pending={pending}
        disabled={!valid || (onSaved !== undefined && week.rules.length === 0)}
        {...(saveLabel ? { saveLabel } : {})}
      />
    </form>
  );
}

function WeekList({
  week,
  onChange,
  canBeOnRequest,
}: Readonly<{ week: Week; onChange: (week: Week) => void; canBeOnRequest: boolean }>) {
  return (
    <section className="grid gap-2 pt-2">
      <h2 className="font-semibold">{Copy.dayByDayTitle}</h2>
      {dayState(week, Weekday.mon) === DayState.open && (
        <Button
          type="button"
          variant="secondary"
          className="justify-self-start"
          onClick={() => {
            onChange(mondayToWorkdays(week));
          }}
        >
          {Copy.mondayToWorkdays}
        </Button>
      )}
      <ul className="divide-y overflow-hidden rounded-xl bg-card shadow-card">
        {WEEK_ORDER.map((weekday) => (
          <WeekDayRow
            key={weekday}
            weekday={weekday}
            week={week}
            onChange={onChange}
            canBeOnRequest={canBeOnRequest}
          />
        ))}
      </ul>
    </section>
  );
}

/** Unsaved hours, named as such next to "Salvar". */
function Draft({ rules }: Readonly<{ rules: RuleWindow[] }>) {
  return (
    <p className="text-sm font-medium text-attention">
      {Copy.afterSave(hoursSummary(rules).value)}
    </p>
  );
}
