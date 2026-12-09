import { useState } from 'react';
import { centsToInput, maskReais, parseReais } from '@/lib/money';
import { FormActions, MaskedField, TextField } from '../setup/fields';
import { ReturnAfterField } from '../setup/return-after-field';
import type { BusinessPackage } from './profile-api';
import { ProfileCopy as Copy } from './profile-copy';

const EMPTY = '';
const MAX_SESSIONS = 100;

interface PackageFormProps {
  initial?: BusinessPackage | undefined;
  pending: boolean;
  onSave: (item: BusinessPackage) => void;
  onCancel: () => void;
  onRemove?: (() => void) | undefined;
}

function usePackageForm(initial: BusinessPackage | undefined) {
  const [name, setName] = useState(initial?.name ?? EMPTY);
  const [price, setPrice] = useState(initial ? centsToInput(initial.priceCents) : EMPTY);
  const [sessions, setSessions] = useState(initial?.sessions ? String(initial.sessions) : EMPTY);
  const [returnAfter, setReturnAfter] = useState<number | null>(initial?.returnAfterDays ?? null);
  const item = (): BusinessPackage | null => {
    const priceCents = parseReais(price);
    const count = Number(sessions);
    if (priceCents === null || !name.trim()) return null;
    const back = count && returnAfter !== null ? { returnAfterDays: returnAfter } : {};
    return { name: name.trim(), priceCents, ...(count ? { sessions: count } : {}), ...back };
  };
  return {
    name,
    setName,
    price,
    setPrice,
    sessions,
    setSessions,
    returnAfter,
    setReturnAfter,
    item,
  };
}

/** Add or edit one package: name, sessions (optional) and the price, masked in reais. */
export function PackageForm(props: Readonly<PackageFormProps>) {
  const { initial, pending, onSave, onCancel, onRemove } = props;
  const form = usePackageForm(initial);
  return (
    <form
      className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const item = form.item();
        if (item) onSave(item);
      }}
    >
      <h2 className="text-lg">{initial ? Copy.editPackage : Copy.newPackage}</h2>
      <TextField
        id="package-name"
        label={Copy.packageName}
        value={form.name}
        onChange={form.setName}
        required
        maxLength={80}
      />
      <PackageNumbers form={form} />
      {/* H-135: only a package with sessions has a "last session". */}
      {Number(form.sessions) > 0 && (
        <ReturnAfterField
          id="package-return-after"
          value={form.returnAfter}
          onChange={form.setReturnAfter}
          copy={{ after: Copy.packageReturnAfter, hint: Copy.packageReturnHint }}
        />
      )}
      <FormActions
        pending={pending}
        disabled={form.item() === null}
        onCancel={onCancel}
        onRemove={onRemove}
      />
    </form>
  );
}

function PackageNumbers({ form }: Readonly<{ form: ReturnType<typeof usePackageForm> }>) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <MaskedField
        id="package-price"
        label={Copy.packagePrice}
        mask={maskReais}
        inputMode="decimal"
        placeholder={Copy.pricePlaceholder}
        value={form.price}
        onChange={form.setPrice}
        required
      />
      <TextField
        id="package-sessions"
        label={Copy.packageSessions}
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_SESSIONS}
        value={form.sessions}
        onChange={form.setSessions}
      />
    </div>
  );
}
