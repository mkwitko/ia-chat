import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { centsToInput, maskReais, parseReais } from '@/lib/money';
import { FormActions, MaskedField, TextField } from '../setup/fields';
import type { Service } from '../setup/setup-api';
import { DiscountKind, type Discount, type DiscountInput } from './discounts-api';
import { DiscountsCopy as Copy } from './discounts-copy';

const ALL = '';
const MAX_PERCENT = 99;
const MAX_CONDITION = 120;
const SELECT_CLASS = 'h-11 rounded-lg border border-input bg-card px-3 text-base';

interface FormProps {
  initial?: Discount | undefined;
  services: Service[];
  pending: boolean;
  onSubmit: (input: DiscountInput) => void;
  onCancel: () => void;
  onRemove?: (() => void) | undefined;
}

function initialValue(initial: Discount | undefined): string {
  if (!initial) return '';
  return initial.kind === DiscountKind.percent
    ? String(initial.value)
    : centsToInput(initial.value);
}

function useDiscountForm(initial: Discount | undefined) {
  const [serviceId, setServiceId] = useState(initial?.serviceId ?? ALL);
  const [kind, setKind] = useState<DiscountKind>(initial?.kind ?? DiscountKind.percent);
  const [value, setValue] = useState(initialValue(initial));
  const [condition, setCondition] = useState(initial?.condition ?? '');
  const [active, setActive] = useState(initial?.active ?? true);
  const input = (): DiscountInput | null => {
    const parsed = kind === DiscountKind.percent ? Number(value) : parseReais(value);
    const valid = parsed !== null && Number.isInteger(parsed) && parsed > 0;
    if (!valid || (kind === DiscountKind.percent && parsed > MAX_PERCENT)) return null;
    return {
      serviceId: serviceId || null,
      kind,
      value: parsed,
      condition: condition.trim() || null,
      active,
    };
  };
  const changeKind = (next: DiscountKind) => {
    setKind(next);
    setValue('');
  };
  return {
    serviceId,
    setServiceId,
    kind,
    changeKind,
    value,
    setValue,
    condition,
    setCondition,
    active,
    setActive,
    input,
  };
}

/** Add or edit one discount: who it covers, how much (percent or reais), the condition, on/off. */
export function DiscountForm(props: Readonly<FormProps>) {
  const { initial, services, pending, onSubmit, onCancel, onRemove } = props;
  const form = useDiscountForm(initial);
  return (
    <form
      className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const input = form.input();
        if (input) onSubmit(input);
      }}
    >
      <h2 className="text-lg">{initial ? Copy.editTitle : Copy.newTitle}</h2>
      <ServicePick services={services} value={form.serviceId} onChange={form.setServiceId} />
      <KindAndValue form={form} />
      <TextField
        id="discount-condition"
        label={Copy.condition}
        placeholder={Copy.conditionPlaceholder}
        hint={Copy.conditionHint}
        value={form.condition}
        onChange={form.setCondition}
        maxLength={MAX_CONDITION}
      />
      <ActiveCheckbox checked={form.active} onChange={form.setActive} />
      <FormActions
        pending={pending}
        disabled={form.input() === null}
        onCancel={onCancel}
        onRemove={onRemove}
      />
    </form>
  );
}

function ServicePick({
  services,
  value,
  onChange,
}: Readonly<{ services: Service[]; value: string; onChange: (id: string) => void }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="discount-service">{Copy.service}</Label>
      <select
        id="discount-service"
        className={SELECT_CLASS}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value={ALL}>{Copy.allServices}</option>
        {services.map((service) => (
          <option key={service.id} value={service.id}>
            {service.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function ActiveCheckbox({
  checked,
  onChange,
}: Readonly<{ checked: boolean; onChange: (value: boolean) => void }>) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input
        type="checkbox"
        className="size-5 accent-primary"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {Copy.active}
    </label>
  );
}

function KindSelect({
  value,
  onChange,
}: Readonly<{ value: DiscountKind; onChange: (kind: DiscountKind) => void }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="discount-kind">{Copy.kind}</Label>
      <select
        id="discount-kind"
        className={SELECT_CLASS}
        value={value}
        onChange={(event) => {
          onChange(
            event.target.value === DiscountKind.fixed ? DiscountKind.fixed : DiscountKind.percent,
          );
        }}
      >
        <option value={DiscountKind.percent}>{Copy.kindPercent}</option>
        <option value={DiscountKind.fixed}>{Copy.kindFixed}</option>
      </select>
    </div>
  );
}

/** One field per line: the kind, then the value in percent or in masked reais. */
function KindAndValue({ form }: Readonly<{ form: ReturnType<typeof useDiscountForm> }>) {
  return (
    <>
      <KindSelect value={form.kind} onChange={form.changeKind} />
      {form.kind === DiscountKind.percent ? (
        <TextField
          id="discount-value"
          label={Copy.percentValue}
          hint={Copy.percentHint}
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_PERCENT}
          value={form.value}
          onChange={form.setValue}
          required
        />
      ) : (
        <MaskedField
          id="discount-value"
          label={Copy.fixedValue}
          mask={maskReais}
          inputMode="decimal"
          placeholder={Copy.pricePlaceholder}
          value={form.value}
          onChange={form.setValue}
          required
        />
      )}
    </>
  );
}
