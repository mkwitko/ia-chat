import { AvailabilityCopy as Copy } from './agenda-copy';
import { planOf, PlanKind, simplified, withPlan, type SimplePlan } from './day-plan';
import { Hours, Many, StateSwitch } from './day-hours';
import { DayState, dayState, withDayState, type Week } from './rules-model';

interface RowProps {
  weekday: number;
  week: Week;
  onChange: (week: Week) => void;
  /** Only where the exceptions are loaded (Horários); the guided setup has two states. */
  canBeOnRequest: boolean;
}

/** One weekday: Atende / Sob consulta / Fechado, then "das 8:00 às 18:00" and the lunch pause. */
export function WeekDayRow({ weekday, week, onChange, canBeOnRequest }: Readonly<RowProps>) {
  const name = Copy.weekdays[weekday] ?? '';
  const state = dayState(week, weekday);
  const plan = planOf(week.rules, weekday);
  const setPlan = (next: SimplePlan) => {
    onChange({ ...week, rules: withPlan(week.rules, weekday, next) });
  };
  return (
    <li className="grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{name}</p>
        <StateSwitch
          name={name}
          state={state}
          canBeOnRequest={canBeOnRequest}
          onChange={(next) => {
            onChange(withDayState(week, weekday, next));
          }}
        />
      </div>
      {state === DayState.onRequest && (
        <p className="text-sm text-muted-foreground">{Copy.onRequestHint}</p>
      )}
      {state === DayState.open && plan.kind === PlanKind.simple && (
        <Hours name={name} plan={plan} onChange={setPlan} />
      )}
      {state === DayState.open && plan.kind === PlanKind.many && (
        <Many
          name={name}
          windows={plan.windows}
          onSimplify={() => {
            setPlan(simplified(plan.windows));
          }}
        />
      )}
    </li>
  );
}
