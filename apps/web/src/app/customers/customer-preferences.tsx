import { Check, Heart } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Section } from '../screens/section';
import { feedback } from '../setup/feedback';
import { TextField } from '../setup/fields';
import { useSavePreferences } from './customers-api';
import { DayPeriod, type CustomerDetail, type CustomerPreferences } from './customers-types';
import { PreferencesCopy as Copy } from './preferences-copy';

// Mirrors CALL_NAME_MAX_CHARS in packages/core/src/profile/service-details.ts (H-80).
const CALL_NAME_MAX = 40;
const ANY = 'any';
const PERIODS = [ANY, DayPeriod.morning, DayPeriod.afternoon, DayPeriod.evening] as const;
const CHIP =
  'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none';
const ON = 'border-transparent bg-primary text-primary-foreground';
const OFF = 'border-input bg-card hover:bg-muted';

/** H-80: how to call the client and the preferred period and days, saved with one button. */
export function PreferencesSection({ customer }: Readonly<{ customer: CustomerDetail }>) {
  const save = useSavePreferences(customer.id);
  const [prefs, setPrefs] = useState<CustomerPreferences>(customer.preferences);
  const set =
    <K extends keyof CustomerPreferences>(key: K) =>
    (value: CustomerPreferences[K]) => {
      setPrefs({ ...prefs, [key]: value });
    };
  return (
    <Section icon={Heart} title={Copy.heading}>
      <form
        className="grid gap-5 px-4 md:px-0"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(prefs, {
            onSuccess: () => toast.success(Copy.saved),
            onError: feedback.onError,
          });
        }}
      >
        <p className="text-sm text-muted-foreground">{Copy.hint}</p>
        <TextField
          id="customer-call-name"
          label={Copy.callName}
          placeholder={Copy.callNamePlaceholder}
          value={prefs.callName ?? ''}
          maxLength={CALL_NAME_MAX}
          onChange={set('callName')}
        />
        <PeriodChips value={prefs.preferredPeriod} onChange={set('preferredPeriod')} />
        <WeekdayChips days={prefs.preferredWeekdays} onChange={set('preferredWeekdays')} />
        <ReturningChip on={prefs.returningClient} onChange={set('returningClient')} />
        <Button type="submit" variant="outline" pending={save.isPending}>
          {Copy.save}
        </Button>
      </form>
    </Section>
  );
}

/** H-281: who was a client before the system gets the texts for existing clients. */
function ReturningChip({
  on,
  onChange,
}: Readonly<{ on: boolean; onChange: (on: boolean) => void }>) {
  return (
    <ChipGroup legend={Copy.returningLegend} hint={Copy.returningHint}>
      <Chip
        on={on}
        onClick={() => {
          onChange(!on);
        }}
      >
        {Copy.returning}
      </Chip>
    </ChipGroup>
  );
}

function PeriodChips({
  value,
  onChange,
}: Readonly<{ value: DayPeriod | null; onChange: (period: DayPeriod | null) => void }>) {
  return (
    <ChipGroup legend={Copy.periodLegend}>
      {PERIODS.map((period) => (
        <Chip
          key={period}
          on={(value ?? ANY) === period}
          onClick={() => {
            onChange(period === ANY ? null : period);
          }}
        >
          {Copy.periods[period]}
        </Chip>
      ))}
    </ChipGroup>
  );
}

function WeekdayChips({
  days,
  onChange,
}: Readonly<{ days: number[]; onChange: (days: number[]) => void }>) {
  const toggle = (day: number) => {
    const next = days.includes(day) ? days.filter((own) => own !== day) : [...days, day];
    onChange(next.toSorted((a, b) => a - b));
  };
  return (
    <ChipGroup legend={Copy.weekdaysLegend} hint={Copy.weekdaysHint}>
      {Copy.weekdays.map((label, day) => (
        <Chip
          key={label}
          on={days.includes(day)}
          label={Copy.weekdayNames[day]}
          onClick={() => {
            toggle(day);
          }}
        >
          {label}
        </Chip>
      ))}
    </ChipGroup>
  );
}

export function ChipGroup({
  legend,
  hint,
  children,
}: Readonly<{ legend: string; hint?: string; children: ReactNode }>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </fieldset>
  );
}

export function Chip({
  on,
  label,
  onClick,
  children,
}: Readonly<{ on: boolean; label?: string | undefined; onClick: () => void; children: string }>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      className={cn(CHIP, on ? ON : OFF)}
      onClick={onClick}
    >
      {on && <Check className="size-4" aria-hidden="true" />}
      {children}
    </button>
  );
}
