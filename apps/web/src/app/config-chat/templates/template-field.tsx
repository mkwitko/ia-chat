import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { maskReais } from '@/lib/money';
import { maskPhone } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { AutoMessageCopy } from '../../growth/auto-message-copy';
import { withPlaceholder } from '../../growth/auto-message-model';
import { AreaField, MaskedField, TextField } from '../../setup/fields';
import { TemplateCopy as Copy } from './template-copy';
import { listOf, toggled } from './template-model';
import { PersonField } from './person-field';
import { SlotField, type SlotsAt } from './slot-field';
import { FieldKind, type Choice, type Field } from './template-types';
import type { ClientOption } from './templates-api';

interface FieldViewProps {
  field: Field;
  value: string;
  choices: readonly Choice[];
  names: readonly string[];
  people: readonly ClientOption[];
  slots: SlotsAt | undefined;
  onChange: (value: string) => void;
}

/** One question of a template, with the control its kind asks for. */
export function FieldView(props: Readonly<FieldViewProps>) {
  const { field, value, onChange } = props;
  const { label, hint, max, min = 1 } = field;
  const id = useId();
  const basics = { id, label, value, onChange, ...(hint ? { hint } : {}) };
  switch (field.kind) {
    case FieldKind.select:
      return <Select {...props} id={id} />;
    case FieldKind.checks:
      return <Checks {...props} />;
    case FieldKind.long:
      return <Long {...props} id={id} />;
    case FieldKind.money:
      return <MaskedField {...basics} mask={maskReais} inputMode="decimal" />;
    case FieldKind.phone:
      return <MaskedField {...basics} mask={maskPhone} inputMode="tel" />;
    case FieldKind.person:
      return <PersonField {...props} />;
    case FieldKind.slot:
      return <SlotField {...props} />;
    case FieldKind.number:
      return <TextField {...basics} type="number" inputMode="numeric" min={min} max={max} />;
    case FieldKind.text:
      return <TextField {...basics} maxLength={max} />;
    case FieldKind.date:
    case FieldKind.time:
      return <TextField {...basics} type={field.kind} />;
    default:
      return field.kind satisfies never;
  }
}

function Select({
  id,
  field,
  value,
  choices,
  onChange,
}: Readonly<FieldViewProps & { id: string }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{field.label}</Label>
      <select
        id={id}
        value={value}
        className="h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {!value && <option value="">{Copy.choose}</option>}
        {choices.map((one) => (
          <option key={one.value} value={one.value}>
            {one.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Labels this short fit two in a row on the phone. */
const SHORT = 14;

function Checks({ field, value, choices, onChange }: Readonly<FieldViewProps>) {
  const on = listOf(value);
  const all = choices.map((one) => one.value);
  const hint = field.hint ?? (field.max === undefined ? undefined : Copy.upTo(field.max));
  const short = choices.every((one) => one.label.length <= SHORT);
  const full = field.max !== undefined && on.length >= field.max;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{field.label}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <div className={cn('grid gap-x-4 sm:grid-cols-2', short && 'grid-cols-2')}>
        {choices.map((one) => (
          <label
            key={one.value}
            className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-pretty has-disabled:cursor-default has-disabled:opacity-60"
          >
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={on.includes(one.value)}
              disabled={full && !on.includes(one.value)}
              onChange={() => {
                onChange(toggled(field, value, { all, item: one.value }));
              }}
            />
            {one.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const NAME_LABELS: Readonly<Record<string, string>> = AutoMessageCopy.placeholderLabels;
const ROWS = 5;

function Long({ id, field, value, names, onChange }: Readonly<FieldViewProps & { id: string }>) {
  return (
    <div className="grid gap-3">
      <AreaField
        id={id}
        label={field.label}
        value={value}
        onChange={onChange}
        maxLength={field.max}
        rows={ROWS}
        {...(field.hint ? { hint: field.hint } : {})}
      />
      {names.length > 0 && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">{AutoMessageCopy.editor.chips}</p>
          <div className="flex flex-wrap gap-2">
            {names.map((name) => (
              <Button
                key={name}
                type="button"
                variant="outline"
                onClick={() => {
                  onChange(withPlaceholder(value, name));
                }}
              >
                {NAME_LABELS[name] ?? name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
