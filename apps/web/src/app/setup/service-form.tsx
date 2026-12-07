import { useState } from 'react';
import { centsToInput, maskReais, parseReais } from '@/lib/money';
import { FormActions, MaskedField, TextField } from './fields';
import { detailsOf, type DetailKey } from './service-details';
import { ServiceDetailsFields } from './service-details-fields';
import { ReturnAfterField } from './return-after-field';
import type { ServiceInput } from './setup-api';
import { ServicesCopy as Copy } from './setup-copy';

const DEFAULT_MINUTES = 60;
const MAX_MINUTES = 600;
const NO_PRICE = '';

interface ServiceFormProps {
  onRemove?: (() => void) | undefined;
  initial?: ServiceInput;
  pending: boolean;
  onSubmit: (input: ServiceInput) => void;
  onCancel: () => void;
}

/** Create or edit one service; the price is masked in reais while typed and stored in cents. */
export function ServiceForm(props: Readonly<ServiceFormProps>) {
  const { pending, onSubmit, onCancel, onRemove } = props;
  const form = useServiceForm(props.initial);
  return (
    <form
      className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const input = form.input();
        if (input) onSubmit(input);
      }}
    >
      <h2 className="text-lg">{props.initial ? Copy.editTitle : Copy.newTitle}</h2>
      <TextField
        id="service-name"
        label={Copy.name}
        placeholder={Copy.namePlaceholder}
        value={form.name}
        onChange={form.setName}
        required
        maxLength={80}
      />
      <ServiceNumbers form={form} />
      <ReturnAfterField value={form.returnAfter} onChange={form.setReturnAfter} />
      <VisibleCheckbox checked={form.visible} onChange={form.setVisible} />
      <ServiceDetailsFields details={form.details} onChange={form.setDetail} />
      <FormActions
        pending={pending}
        disabled={form.input() === null}
        onCancel={onCancel}
        onRemove={onRemove}
      />
    </form>
  );
}

function useServiceForm(initial: ServiceInput | undefined) {
  const [name, setName] = useState(initial?.name ?? '');
  const [minutes, setMinutes] = useState(String(initial?.durationMinutes ?? DEFAULT_MINUTES));
  const [price, setPrice] = useState(initial ? centsToInput(initial.priceCents) : NO_PRICE);
  const [visible, setVisible] = useState(initial?.visibleToPatient ?? true);
  const [returnAfter, setReturnAfter] = useState<number | null>(initial?.returnAfterDays ?? null);
  const [details, setDetails] = useState(detailsOf(initial));
  const setDetail = (key: DetailKey, value: string) => {
    setDetails({ ...details, [key]: value });
  };
  const input = (): ServiceInput | null => {
    const priceCents = parseReais(price);
    if (priceCents === null || !name.trim()) return null;
    const base = { name, durationMinutes: Number(minutes), priceCents, visibleToPatient: visible };
    return { ...base, returnAfterDays: returnAfter, ...details };
  };
  return {
    ...{ name, setName, minutes, setMinutes, price, setPrice },
    ...{ visible, setVisible, details, setDetail, input, returnAfter, setReturnAfter },
  };
}

function VisibleCheckbox({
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
      {Copy.visible}
    </label>
  );
}

function ServiceNumbers({ form }: Readonly<{ form: ReturnType<typeof useServiceForm> }>) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <MaskedField
        id="service-price"
        label={Copy.price}
        mask={maskReais}
        value={form.price}
        onChange={form.setPrice}
        placeholder={Copy.pricePlaceholder}
        inputMode="decimal"
        required
      />
      <TextField
        id="service-minutes"
        label={Copy.duration}
        value={form.minutes}
        onChange={form.setMinutes}
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={MAX_MINUTES}
      />
    </div>
  );
}
