import { useState } from 'react';
import { toast } from 'sonner';
import { locale } from '@/i18n/locale';
import { notifyError } from '@/lib/notify';
import { FormActions, TextField } from '../setup/fields';
import { useGrantCourtesy, type ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { Select } from './operator-select';
import { addDays, addMonths } from './operator-time';

const PLANS = ['essencial', 'agenda', 'pro', 'clinica'];
const FEE_WAIVED = 'waived';
const FEE_PAID = 'paid';
/** The quick choices; "outro prazo" takes any whole number of months up to the maximum. */
const MonthChoice = { one: 1, quarter: 3, half: 6, year: 12 } as const;
const MONTH_CHOICES = Object.values(MonthChoice);
/** Free days (owner, 16/12/2026): quick day choices; a value is a month count, or "d" plus days. */
const DAY_PREFIX = 'd';
const DayChoice = { week: 7, fortnight: 15, month: 30 } as const;
const DAY_CHOICES = Object.values(DayChoice);
const CUSTOM = 'custom';
const CUSTOM_DAYS = 'custom-days';
const DEFAULT_MONTHS = String(MonthChoice.year);
const MAX_MONTHS = 36;
const MAX_DAYS = 365;
const MONTH_OPTIONS = [
  ...DAY_CHOICES.map((d) => ({
    value: `${DAY_PREFIX}${String(d)}`,
    label: Copy.courtesy.daysOption(d),
  })),
  ...MONTH_CHOICES.map((m) => ({ value: String(m), label: Copy.courtesy.monthsOption(m) })),
  { value: CUSTOM, label: Copy.courtesy.monthsCustom },
  { value: CUSTOM_DAYS, label: Copy.courtesy.daysCustom },
];
const PLAN_OPTIONS = PLANS.map((id) => ({ value: id, label: id }));
const FEE_OPTIONS = [
  { value: FEE_WAIVED, label: Copy.courtesy.waived },
  { value: FEE_PAID, label: Copy.courtesy.paid },
];
const CALLBACKS = {
  onSuccess: () => toast.success(Copy.courtesy.done),
  onError: () => notifyError(Copy.courtesy.failed),
};
const DATE = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

type Term = { months: number } | { days: number };

function whole(value: string, max: number): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/** The term chosen (months or days), or null while the custom field is empty or out of range. */
function termOf(choice: string, custom: string): Term | null {
  if (choice === CUSTOM_DAYS) return daysTerm(custom);
  if (choice.startsWith(DAY_PREFIX)) return daysTerm(choice.slice(DAY_PREFIX.length));
  const months = whole(choice === CUSTOM ? custom : choice, MAX_MONTHS);
  return months === null ? null : { months };
}

function daysTerm(value: string): Term | null {
  const days = whole(value, MAX_DAYS);
  return days === null ? null : { days };
}

function endDate(term: Term): Date {
  const now = new Date();
  return 'days' in term ? addDays(now, term.days) : addMonths(now, term.months);
}

/** Opens a client by hand while Asaas is not live: plan, setup fee, and for how many months. */
export function CourtesyPanel({ client }: Readonly<{ client: ClientRow }>) {
  return (
    <section className="grid gap-4 rounded-xl bg-card p-4 shadow-card">
      <h2 className="text-lg">{Copy.courtesy.heading(client.name)}</h2>
      <p className="text-sm text-muted-foreground">{Copy.courtesy.hint}</p>
      <CourtesyForm client={client} />
    </section>
  );
}

function CourtesyForm({ client }: Readonly<{ client: ClientRow }>) {
  const [plan, setPlan] = useState(PLANS.includes(client.plan) ? client.plan : (PLANS[0] ?? ''));
  const [setupFee, setSetupFee] = useState(FEE_WAIVED);
  const [choice, setChoice] = useState(DEFAULT_MONTHS);
  const [custom, setCustom] = useState('');
  const grant = useGrantCourtesy();
  const term = termOf(choice, custom);
  return (
    <form
      className="grid gap-3 md:max-w-xl"
      onSubmit={(event) => {
        event.preventDefault();
        if (term) grant.mutate({ tenantId: client.id, plan, setupFee, ...term }, CALLBACKS);
      }}
    >
      <PlanField value={plan} onChange={setPlan} />
      <MonthsField
        choice={choice}
        custom={custom}
        term={term}
        onChoice={setChoice}
        onCustom={setCustom}
      />
      <FeeField value={setupFee} onChange={setSetupFee} />
      <FormActions
        pending={grant.isPending}
        disabled={term === null}
        saveLabel={Copy.courtesy.submit}
      />
    </form>
  );
}

interface MonthsProps {
  choice: string;
  custom: string;
  term: Term | null;
  onChoice: (value: string) => void;
  onCustom: (value: string) => void;
}

/** H-169: how long the plan holds, with the end date shown before saving. */
function MonthsField({ choice, custom, term, onChoice, onCustom }: Readonly<MonthsProps>) {
  return (
    <>
      <Select
        id="courtesy-months"
        label={Copy.courtesy.months}
        value={choice}
        options={MONTH_OPTIONS}
        onChange={onChoice}
      />
      {(choice === CUSTOM || choice === CUSTOM_DAYS) && (
        <TextField
          id="courtesy-months-custom"
          label={
            choice === CUSTOM ? Copy.courtesy.monthsCustomLabel : Copy.courtesy.daysCustomLabel
          }
          value={custom}
          onChange={onCustom}
          inputMode="numeric"
        />
      )}
      {term && (
        <p className="text-sm text-muted-foreground">
          {Copy.courtesy.endsOn(DATE.format(endDate(term)))}
        </p>
      )}
    </>
  );
}

interface ChoiceProps {
  value: string;
  onChange: (value: string) => void;
}

const PlanField = ({ value, onChange }: Readonly<ChoiceProps>) => (
  <Select
    id="courtesy-plan"
    label={Copy.courtesy.plan}
    value={value}
    options={PLAN_OPTIONS}
    onChange={onChange}
  />
);

const FeeField = ({ value, onChange }: Readonly<ChoiceProps>) => (
  <Select
    id="courtesy-fee"
    label={Copy.courtesy.fee}
    value={value}
    options={FEE_OPTIONS}
    onChange={onChange}
  />
);
