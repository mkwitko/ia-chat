interface SwitchRowProps {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  /** A short tag after the label (the plan that has it). */
  tag?: string | undefined;
}

// A real switch (owner, 02/12/2026: the screens looked plain): the track slides, the thumb follows.
export const TRACK =
  'relative h-6 w-11 shrink-0 rounded-full bg-line-strong transition-colors duration-200 peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-50 motion-reduce:transition-none after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-card after:shadow-sm after:transition-transform after:duration-200 peer-checked:after:translate-x-5 motion-reduce:after:transition-none';

/** One owner switch: label and explanation on the left, the switch on the right. */
export function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled = false,
  onChange,
  tag,
}: Readonly<SwitchRowProps>) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 cursor-pointer items-start justify-between gap-4 has-disabled:cursor-not-allowed"
    >
      <SwitchText id={id} label={label} hint={hint} tag={tag} />
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="peer sr-only"
        aria-describedby={`${id}-hint`}
        checked={checked}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span aria-hidden="true" className={`${TRACK} mt-0.5`} />
    </label>
  );
}

function SwitchText({
  id,
  label,
  hint,
  tag,
}: Readonly<Pick<SwitchRowProps, 'id' | 'label' | 'hint' | 'tag'>>) {
  return (
    <span className="grid flex-1 gap-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {label}
        {tag && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {tag}
          </span>
        )}
      </span>
      <span id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </span>
    </span>
  );
}
