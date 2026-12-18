import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { feedback } from '../setup/feedback';
import { FormActions } from '../setup/fields';
import { AvailabilityCopy as Copy } from './agenda-copy';
import { useSaveRules, type RuleWindow } from './agenda-api';
import { hoursSummary } from '../clinic/clinic-model';
import { CopyDay } from './copy-day';
import { WeekPreview } from './week-preview';
import { NEW_WINDOW, startingRules, WEEK_ORDER, validWindows } from './rules-model';

/** RF-40: weekly windows, more than one per day. Saved all at once; the API replaces the set. */
interface EditorProps {
  initial: RuleWindow[];
  /** The guided setup confirms and advances with one tap. */
  onSaved?: () => void;
  saveLabel?: string;
  /** Whose hours; absent: the first professional's. */
  professionalId?: string | undefined;
}

export function RulesEditor(props: Readonly<EditorProps>) {
  const { onSaved, saveLabel } = props;
  const [rules, setRules] = useState(() => startingRules(props.initial));
  const save = useSaveRules(props.professionalId);
  const valid = validWindows(rules);
  const changed = JSON.stringify(rules) !== JSON.stringify(props.initial);
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(rules, {
          onSuccess: () => {
            feedback.onSuccess();
            onSaved?.();
          },
          onError: feedback.onError,
        });
      }}
    >
      <WeekPreview rules={rules} />
      <WeekList rules={rules} onChange={setRules} />
      {!valid && (
        <p role="alert" className="text-sm text-danger">
          {Copy.invalidWindows}
        </p>
      )}
      {changed && <Draft rules={rules} />}
      <FormActions
        pending={save.isPending}
        disabled={!valid || (onSaved !== undefined && rules.length === 0)}
        {...(saveLabel ? { saveLabel } : {})}
      />
    </form>
  );
}

/**
 * Exceptions (lunch break, Saturday morning) under their own heading, always open (owner,
 * 02/12/2026: the folding bar "Ajustar dia a dia" did not look right).
 */
function WeekList({ rules, onChange }: Readonly<Omit<RowProps, 'weekday'>>) {
  return (
    <section className="grid gap-2 pt-2">
      <h2 className="font-semibold">{Copy.dayByDayTitle}</h2>
      <p className="text-sm text-muted-foreground">{Copy.dayByDayHint}</p>
      <ul className="divide-y overflow-hidden rounded-xl bg-card shadow-card">
        {WEEK_ORDER.map((weekday) => (
          <WeekdayRow key={weekday} weekday={weekday} rules={rules} onChange={onChange} />
        ))}
      </ul>
    </section>
  );
}

/** Unsaved hours, named as such next to "Salvar". */
function Draft({ rules }: Readonly<{ rules: RuleWindow[] }>) {
  return (
    <p className="text-sm font-medium text-attention">
      {Copy.afterSave(hoursSummary(rules).value)}
    </p>
  );
}

interface RowProps {
  weekday: number;
  rules: RuleWindow[];
  onChange: (rules: RuleWindow[]) => void;
}

function WeekdayRow({ weekday, rules, onChange }: Readonly<RowProps>) {
  const name = Copy.weekdays[weekday] ?? '';
  const mine = rules.filter((rule) => rule.weekday === weekday);
  const patch = (rule: RuleWindow, change: Partial<RuleWindow>) => {
    onChange(rules.map((item) => (item === rule ? { ...item, ...change } : item)));
  };
  return (
    <li className="grid gap-2 p-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-center">
      <p className="font-semibold">{name}</p>
      <div className="grid gap-2">
        {mine.length === 0 && <p className="text-sm text-muted-foreground">{Copy.closed}</p>}
        {mine.map((rule, index) => (
          <WindowRow
            key={`${String(index)}-${rule.start}`}
            name={name}
            rule={rule}
            onPatch={(change) => {
              patch(rule, change);
            }}
            onRemove={() => {
              onChange(rules.filter((item) => item !== rule));
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <AddWindow
          name={name}
          label={mine.length === 0 ? Copy.openDay : Copy.addBreak}
          onAdd={() => {
            onChange([...rules, { weekday, ...NEW_WINDOW }]);
          }}
        />
        <CopyDay weekday={weekday} rules={rules} onChange={onChange} />
      </div>
    </li>
  );
}

/** "Intervalo" adds a second window; on a closed day it reads "Atender". */
function AddWindow({
  name,
  label,
  onAdd,
}: Readonly<{ name: string; label: string; onAdd: () => void }>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="justify-self-start"
      aria-label={`${name}: ${Copy.addWindow}`}
      onClick={onAdd}
    >
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );
}

function TimeInput({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: string; onChange: (value: string) => void }>) {
  return (
    <Input
      type="time"
      aria-label={label}
      value={value}
      required
      className="w-32"
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}

interface WindowProps {
  name: string;
  rule: RuleWindow;
  onPatch: (change: Partial<RuleWindow>) => void;
  onRemove: () => void;
}

function WindowRow({ name, rule, onPatch, onRemove }: Readonly<WindowProps>) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        {Copy.from}
      </span>
      <TimeInput
        label={`${name}: ${Copy.from}`}
        value={rule.start}
        onChange={(start) => {
          onPatch({ start });
        }}
      />
      <span className="text-sm text-muted-foreground" aria-hidden="true">
        {Copy.toShort}
      </span>
      <TimeInput
        label={`${name}: ${Copy.to}`}
        value={rule.end}
        onChange={(end) => {
          onPatch({ end });
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-danger"
        aria-label={`${name}: ${Copy.removeWindow}`}
        title={Copy.removeWindow}
        onClick={onRemove}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}
