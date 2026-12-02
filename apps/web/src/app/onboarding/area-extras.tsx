import { useState } from 'react';
import { cn } from '@/lib/utils';
import { ServiceFormat, useProfilePatch, type BusinessProfile } from '../profile/profile-api';
import { notifySaveError } from '../setup/feedback';
import { AreaField, TextField } from '../setup/fields';
import { AreaExtrasCopy as Copy } from './area-extras-copy';

// H-70: format, health plans, audience and preparation; each change saves on its own.

const MAX_SHORT = 120;
const MAX_TEXT = 600;
const AREA_ROWS = 3;
const SAVE = { onError: notifySaveError };
const CHIP =
  'inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors';
const ON = 'border-primary bg-primary text-primary-foreground';
const OFF = 'border-line-strong bg-card hover:border-primary';

type TextKey = 'homeArea' | 'insurances' | 'audience' | 'preparation';

interface PartProps {
  current: BusinessProfile;
  save: (change: Partial<BusinessProfile>) => void;
  saveText: (key: TextKey) => (value: string) => void;
}

export function AreaExtras() {
  const { profile, patch } = useProfilePatch();
  if (!profile.data) return null;
  const current = profile.data.profile;
  const save = (change: Partial<BusinessProfile>) => {
    patch(change, SAVE);
  };
  const saveText = (key: TextKey) => (value: string) => {
    save({ [key]: value.trim() || undefined });
  };
  const part = { current, save, saveText };
  return (
    <div className="grid gap-6">
      <FormatPart {...part} />
      <InsurancePart {...part} />
      <Saved
        id="extras-audience"
        label={Copy.audience}
        initial={current.audience}
        placeholder={Copy.audiencePlaceholder}
        onSave={saveText('audience')}
        area
      />
      <Saved
        id="extras-preparation"
        label={Copy.preparation}
        initial={current.preparation}
        placeholder={Copy.preparationPlaceholder}
        onSave={saveText('preparation')}
        area
      />
    </div>
  );
}

function FormatPart({ current, save, saveText }: Readonly<PartProps>) {
  const formats = current.serviceFormats ?? [];
  return (
    <>
      <Formats
        value={formats}
        onChange={(serviceFormats) => {
          save({ serviceFormats });
        }}
      />
      {formats.includes(ServiceFormat.home) && (
        <Saved
          id="extras-home"
          label={Copy.homeArea}
          initial={current.homeArea}
          max={MAX_SHORT}
          placeholder={Copy.homeAreaPlaceholder}
          onSave={saveText('homeArea')}
        />
      )}
    </>
  );
}

function InsurancePart({ current, save, saveText }: Readonly<PartProps>) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 font-semibold">{Copy.insurancesHeading}</legend>
      <Saved
        id="extras-insurances"
        label={Copy.insurances}
        initial={current.insurances}
        placeholder={Copy.insurancesPlaceholder}
        onSave={saveText('insurances')}
        area
      />
      <Check
        label={Copy.privateOnly}
        checked={current.privateOnly ?? false}
        onChange={(privateOnly) => {
          save({ privateOnly });
        }}
      />
      <Check
        label={Copy.receipt}
        checked={current.reimbursementReceipt ?? false}
        onChange={(reimbursementReceipt) => {
          save({ reimbursementReceipt });
        }}
      />
    </fieldset>
  );
}

function Formats({
  value,
  onChange,
}: Readonly<{ value: ServiceFormat[]; onChange: (next: ServiceFormat[]) => void }>) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 font-semibold">{Copy.formatLegend}</legend>
      <p className="text-sm text-muted-foreground">{Copy.formatHint}</p>
      <div className="flex flex-wrap gap-2">
        {Copy.formats.map(({ value: format, label }) => {
          const on = value.includes(format);
          return (
            <button
              key={format}
              type="button"
              aria-pressed={on}
              className={cn(CHIP, on ? ON : OFF)}
              onClick={() => {
                onChange(on ? value.filter((item) => item !== format) : [...value, format]);
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function Check({
  label,
  checked,
  onChange,
}: Readonly<{ label: string; checked: boolean; onChange: (value: boolean) => void }>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        className="size-5 accent-primary"
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

interface SavedProps {
  id: string;
  label: string;
  initial: string | undefined;
  placeholder: string;
  onSave: (value: string) => void;
  max?: number;
  area?: boolean;
}

/** A text saved when the field loses focus and the value changed. */
function Saved(props: Readonly<SavedProps>) {
  const { id, label, initial = '', placeholder, onSave, max = MAX_TEXT, area } = props;
  const [text, setText] = useState(initial);
  const field = { id, label, placeholder, value: text, onChange: setText, maxLength: max };
  return (
    <div
      onBlur={() => {
        if (text !== initial) onSave(text);
      }}
    >
      {area ? <AreaField {...field} rows={AREA_ROWS} /> : <TextField {...field} />}
    </div>
  );
}
