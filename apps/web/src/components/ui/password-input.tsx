import { Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { PasswordCopy } from '@/copy';
import { cn } from '@/lib/utils';
import { Input } from './input';

/** Input type and button label for each visibility state. */
export function passwordToggle(visible: boolean) {
  return visible
    ? ({ type: 'text', label: PasswordCopy.hide } as const)
    : ({ type: 'password', label: PasswordCopy.show } as const);
}

/** A password `Input` with an eye button; the button never takes focus from the field on click. */
export function PasswordInput({
  className,
  ...props
}: Readonly<Omit<ComponentProps<'input'>, 'type'>>) {
  const [visible, setVisible] = useState(false);
  const { type, label } = passwordToggle(visible);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input {...props} type={type} className={cn('pr-12', className)} />
      <button
        type="button"
        aria-label={label}
        aria-pressed={visible}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onClick={() => {
          setVisible((current) => !current);
        }}
        className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
