import { cn } from '@/lib/utils';

interface ChoicePillsProps<T> {
  /** Radio group name, unique on the page. */
  name: string;
  /** Read by screen readers: what is being chosen. */
  legend: string;
  /** `count` shows after the label as a quiet number ("Para você 2"). */
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  /** Tighter pills: one row at 360 px (Conversas, Clientes, Resultados) and in a narrow column. */
  compact?: boolean;
}

/**
 * The one filter pattern of the panel (Conversas, Clientes, Resultados): pills that wrap onto
 * as many rows as they need, never a sideways scroll; the chosen one in ink.
 */
export function ChoicePills<T>({
  name,
  legend,
  options,
  value,
  onChange,
  compact = false,
}: Readonly<ChoicePillsProps<T>>) {
  return (
    <fieldset className={cn('flex flex-wrap px-4 py-2 md:px-0', compact ? 'gap-1.5' : 'gap-2')}>
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.label}
          className={cn(
            compact ? 'px-2.5' : 'px-4',
            'flex min-h-11 cursor-pointer items-center rounded-full border text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
            value === option.value
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-card text-muted-foreground hover:border-line-strong hover:text-foreground',
          )}
        >
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={value === option.value}
            onChange={() => {
              onChange(option.value);
            }}
          />
          {option.label}
          {option.count !== undefined && (
            <span className="ml-1.5 font-normal tabular-nums opacity-75">{option.count}</span>
          )}
        </label>
      ))}
    </fieldset>
  );
}
