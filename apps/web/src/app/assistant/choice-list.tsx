import type { ReactNode } from 'react';

export interface Choice<T extends string> {
  value: T;
  label: string;
  body: string;
  /** Extra content under the selected option only (preview, warning). */
  detail?: ReactNode;
}

interface ChoiceListProps<T extends string> {
  name: string;
  legend: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/** Native radio buttons as cards: keyboard, screen reader and 44 px targets for free. */
export function ChoiceList<T extends string>(props: Readonly<ChoiceListProps<T>>) {
  const { name, legend, choices, value, onChange, disabled } = props;
  return (
    <fieldset className="grid gap-3" disabled={disabled}>
      <legend className="pb-3 text-lg font-semibold">{legend}</legend>
      <div className="grid items-start gap-3 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="flex cursor-pointer gap-3 rounded-2xl bg-card p-5 shadow-card transition-colors hover:bg-muted/60 has-checked:bg-jade-soft has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              onChange={() => {
                onChange(choice.value);
              }}
              className="mt-1 size-5 shrink-0 accent-primary"
            />
            <span className="grid min-w-0 gap-1">
              <span className="font-semibold">{choice.label}</span>
              <span className="text-sm text-muted-foreground">{choice.body}</span>
              {value === choice.value && choice.detail}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
