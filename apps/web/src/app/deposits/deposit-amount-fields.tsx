import type { Dispatch, SetStateAction } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCents, maskReais } from '@/lib/money';
import { ChoicePills } from '../screens/choice-pills';
import { AmountKind, type DepositService, type DepositSettingsView } from './deposits-api';
import { DepositsCopy as Copy } from './deposits-copy';
import { maskPercent, withKind, type PrepaymentForm } from './prepayment-model';

// H-85: how much the deposit is: one default (fixed in reais or a percent of the catalog price)
// and, optionally, a different one per service. Inputs are masked as the professional types.

const FIELD = 'grid gap-2';
const PERCENT_SIGN = '%';
const KINDS = [
  { value: AmountKind.fixed, label: Copy.kindFixed },
  { value: AmountKind.percent, label: Copy.kindPercent },
] as const;

const maskOf = (kind: AmountKind) => (kind === AmountKind.fixed ? maskReais : maskPercent);

interface AmountProps {
  view: DepositSettingsView;
  form: PrepaymentForm;
  setFormState: Dispatch<SetStateAction<PrepaymentForm>>;
}

export function AmountFields({ view, form, setFormState }: Readonly<AmountProps>) {
  const percent = form.amountKind === AmountKind.percent;
  const mask = maskOf(form.amountKind);
  return (
    <div className="grid gap-5">
      <div className={FIELD}>
        <p className="text-lg font-semibold">{Copy.kindLegend}</p>
        <ChoicePills
          name="deposit-kind"
          legend={Copy.kindLegend}
          options={KINDS}
          value={form.amountKind}
          onChange={(kind) => {
            setFormState((current) => withKind(current, kind));
          }}
          compact
        />
      </div>
      <AmountInput
        id="deposit-default"
        label={percent ? Copy.percentAmount : Copy.fixedAmount}
        hint={Copy.amountHint}
        percent={percent}
        value={form.amount}
        onChange={(text) => {
          setFormState((current) => ({ ...current, amount: mask(text) }));
        }}
      />
      <fieldset className="grid gap-4">
        <legend className="pb-2 text-base font-medium">{Copy.services}</legend>
        {view.services.map((service) => (
          <ServiceAmount
            key={service.id}
            service={service}
            form={form}
            setFormState={setFormState}
          />
        ))}
      </fieldset>
    </div>
  );
}

interface ServiceProps {
  service: DepositService;
  form: PrepaymentForm;
  setFormState: AmountProps['setFormState'];
}

function ServiceAmount({ service, form, setFormState }: Readonly<ServiceProps>) {
  const percent = form.amountKind === AmountKind.percent;
  const mask = maskOf(form.amountKind);
  const price = formatCents(service.priceCents);
  return (
    <AmountInput
      id={`deposit-${service.id}`}
      label={service.name}
      hint={percent ? Copy.percentOf(price) : Copy.serviceAmountHint}
      percent={percent}
      value={form.overrides[service.id] ?? ''}
      onChange={(text) => {
        setFormState((current) => ({
          ...current,
          overrides: { ...current.overrides, [service.id]: mask(text) },
        }));
      }}
    />
  );
}

interface AmountInputProps {
  id: string;
  label: string;
  hint: string;
  percent: boolean;
  value: string;
  onChange: (text: string) => void;
}

function AmountInput({ id, label, hint, percent, value, onChange }: Readonly<AmountInputProps>) {
  return (
    <div className={FIELD}>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode={percent ? 'numeric' : 'decimal'}
          className="max-w-40"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
        {percent && <span aria-hidden="true">{PERCENT_SIGN}</span>}
      </div>
      <p className="text-sm text-muted-foreground">{hint}</p>
    </div>
  );
}
