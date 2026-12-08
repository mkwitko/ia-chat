import type { ChangeEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ChoiceList } from '../assistant/choice-list';
import { DepositMethod, type DepositSettingsView } from './deposits-api';
import { DepositsCopy as Copy } from './deposits-copy';
import { HALF_HOUR, type PrepaymentForm, type SetForm } from './prepayment-model';

// H-52, H-85: whether the slot waits for the money (and for how long), the accepted methods
// (card stays "em breve" until a provider has it) and the Pix key the money goes to.

const QUARTER_HOUR = 15;
const ONE_HOUR = 60;
const TWO_HOURS = 120;
const FOUR_HOURS = 240;
const HOLD_OPTIONS = [QUARTER_HOUR, HALF_HOUR, ONE_HOUR, TWO_HOURS, FOUR_HOURS] as const;
const FIELD = 'grid gap-2';
const YES = 'yes';
const NO = 'no';
const REQUIRED = [
  { value: YES, label: Copy.requiredYes, body: Copy.requiredYesBody },
  { value: NO, label: Copy.requiredNo, body: Copy.requiredNoBody },
] as const;

type TextKey = 'pixKey' | 'receiverName' | 'city' | 'refundPolicy';
type FieldsProps = Readonly<{ form: PrepaymentForm; setForm: SetForm }>;

export function RequiredFields({ form, setForm }: FieldsProps) {
  return (
    <div className="grid gap-5">
      <ChoiceList
        name="prepayment-required"
        legend={Copy.requiredLegend}
        choices={REQUIRED}
        value={form.required ? YES : NO}
        onChange={(value) => {
          setForm({ required: value === YES });
        }}
      />
      {form.required && (
        <div className={FIELD}>
          <Label htmlFor="pix-hold">{Copy.holdMinutes}</Label>
          <select
            id="pix-hold"
            className="h-11 w-fit rounded-lg border border-line-strong bg-card px-3 text-base"
            value={form.holdMinutes}
            onChange={(event) => {
              setForm({ holdMinutes: Number(event.target.value) });
            }}
          >
            {HOLD_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {Copy.minutes(option)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

function Methods({ view }: Readonly<{ view: DepositSettingsView }>) {
  const cardReady = view.availableMethods.includes(DepositMethod.card);
  return (
    <fieldset className="grid gap-3">
      <legend className="pb-2 text-lg font-semibold">{Copy.methodsLegend}</legend>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-primary" checked disabled />
        {Copy.methodPix}
      </label>
      <label className="flex min-h-11 items-center gap-3 text-muted-foreground">
        <input type="checkbox" className="size-5" checked={false} disabled={!cardReady} readOnly />
        {Copy.methodCard}
        {!cardReady && (
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
            {Copy.soon}
          </span>
        )}
      </label>
    </fieldset>
  );
}

export function ReceiverFields({
  view,
  form,
  setForm,
}: FieldsProps & { view: DepositSettingsView }) {
  const text = (key: TextKey) => ({
    value: form[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm({ [key]: event.target.value });
    },
  });
  return (
    <div className="grid gap-5">
      <Methods view={view} />
      <fieldset className="grid gap-5">
        <legend className="pb-2 text-lg font-semibold">{Copy.receiverLegend}</legend>
        <Field
          id="pix-key"
          label={Copy.pixKey}
          hint={Copy.pixKeyHint}
          {...text('pixKey')}
          required
        />
        <Field id="pix-name" label={Copy.receiverName} {...text('receiverName')} required />
        <Field id="pix-city" label={Copy.city} {...text('city')} required />
        <div className={FIELD}>
          <Label htmlFor="pix-refund">{Copy.refundPolicy}</Label>
          <Textarea id="pix-refund" {...text('refundPolicy')} />
        </div>
      </fieldset>
    </div>
  );
}

type FieldProps = { id: string; label: string; hint?: string } & Parameters<typeof Input>[0];

function Field({ id, label, hint, ...input }: Readonly<FieldProps>) {
  return (
    <div className={FIELD}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...input} />
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
}
