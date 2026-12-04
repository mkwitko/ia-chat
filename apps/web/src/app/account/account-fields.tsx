import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { TextField } from '../setup/fields';
import { AccountCopy } from './account-copy';

const MIN_PASSWORD = 8;

interface ValueProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export function EmailField(props: Readonly<ValueProps>) {
  return (
    <TextField
      {...props}
      label={AccountCopy.email}
      type="email"
      autoComplete="email"
      inputMode="email"
      required
    />
  );
}

export const passwordsMatch = (password: string, confirm: string) => password === confirm;

/** The new password and its confirmation; the pair only submits when both match. */
export function usePasswordPair() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  return { password, setPassword, confirm, setConfirm, matches: passwordsMatch(password, confirm) };
}

type Pair = ReturnType<typeof usePasswordPair>;

/** Sign-up and reset: browsers offer to generate and save it. */
export function NewPasswordFields({ id, pair }: Readonly<{ id: string; pair: Pair }>) {
  const mismatch = pair.confirm.length > 0 && !pair.matches;
  return (
    <>
      <PasswordField
        id={id}
        label={AccountCopy.password}
        value={pair.password}
        onChange={pair.setPassword}
        hint={AccountCopy.passwordHint}
        minLength={MIN_PASSWORD}
      />
      <PasswordField
        id={`${id}-confirm`}
        label={AccountCopy.confirmPassword}
        value={pair.confirm}
        onChange={pair.setConfirm}
        error={mismatch ? AccountCopy.passwordMismatch : undefined}
      />
    </>
  );
}

interface PasswordFieldProps extends ValueProps {
  label: string;
  hint?: string;
  error?: string | undefined;
  minLength?: number;
}

function PasswordField(props: Readonly<PasswordFieldProps>) {
  const { id, label, value, onChange, hint, error, minLength } = props;
  const note = error ?? hint;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <PasswordInput
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        autoComplete="new-password"
        required
        minLength={minLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
      {note && (
        <p
          id={`${id}-note`}
          role={error ? 'alert' : undefined}
          className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
        >
          {note}
        </p>
      )}
    </div>
  );
}
