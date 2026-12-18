import { Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AvailabilityCopy as Text } from './agenda-copy';
import type { RuleWindow } from './agenda-api';
import { copyDay, WEEK_ORDER } from './rules-model';

interface CopyDayProps {
  weekday: number;
  rules: RuleWindow[];
  onChange: (rules: RuleWindow[]) => void;
}

/** "Copiar para…": repeats this day's hours on the days the owner ticks (replacing theirs). */
export function CopyDay({ weekday, rules, onChange }: Readonly<CopyDayProps>) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<readonly number[]>([]);
  const name = Text.weekdays[weekday] ?? '';
  const close = () => {
    setOpen(false);
    setDays([]);
  };
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="justify-self-start"
        aria-label={`${name}: ${Text.copyTo}`}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Copy aria-hidden="true" />
        {Text.copyTo}
      </Button>
    );
  }
  return (
    <CopyPicker
      weekday={weekday}
      days={days}
      onToggle={(day) => {
        setDays(days.includes(day) ? days.filter((d) => d !== day) : [...days, day]);
      }}
      onCopy={() => {
        onChange(copyDay(rules, weekday, days));
        close();
      }}
      onCancel={close}
    />
  );
}

interface PickerProps {
  weekday: number;
  days: readonly number[];
  onToggle: (day: number) => void;
  onCopy: () => void;
  onCancel: () => void;
}

function CopyPicker({ weekday, days, onToggle, onCopy, onCancel }: Readonly<PickerProps>) {
  const name = Text.weekdays[weekday] ?? '';
  return (
    <fieldset className="grid gap-2 sm:col-span-3">
      <legend className="sr-only">{Text.copyDays(name)}</legend>
      <div className="flex flex-wrap gap-2">
        {WEEK_ORDER.filter((day) => day !== weekday).map((day) => {
          const on = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() => {
                onToggle(day);
              }}
              className={cn(
                'min-h-11 min-w-11 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card',
              )}
            >
              {Text.weekdaysShort[day]}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Button type="button" disabled={days.length === 0} onClick={onCopy}>
          {Text.copyDo}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {Text.copyCancel}
        </Button>
      </div>
    </fieldset>
  );
}
