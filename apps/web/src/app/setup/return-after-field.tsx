import { Label } from '@/components/ui/label';
import { ServiceDetailsCopy as Copy } from './service-details-copy';

// H-104: "lembrar o cliente de voltar depois de N dias", per service; empty = off.

const OFF = '';
const ONE_MONTH = 30;
const TWO_MONTHS = 60;
const THREE_MONTHS = 90;
const SIX_MONTHS = 180;
const COMMON_DAYS = [ONE_MONTH, TWO_MONTHS, THREE_MONTHS, SIX_MONTHS] as const;

/** The usual choices, plus the saved value when it is something else (set through the API). */
export const returnOptions = (current: number | null): number[] =>
  [...new Set([...COMMON_DAYS, ...(current === null ? [] : [current])])].sort((a, b) => a - b);

interface ReturnAfterProps {
  value: number | null;
  onChange: (days: number | null) => void;
  /** H-135: the package form reuses the field with its own id and words. */
  id?: string;
  copy?: { after: (days: number) => string; hint: string };
}

export function ReturnAfterField({
  value,
  onChange,
  id = 'service-return-after',
  copy = { after: Copy.returnAfter, hint: Copy.returnHint },
}: Readonly<ReturnAfterProps>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{Copy.returnLabel}</Label>
      <select
        id={id}
        aria-describedby={`${id}-hint`}
        className="h-11 w-fit max-w-full rounded-lg border border-line-strong bg-card px-3 text-base"
        value={value === null ? OFF : String(value)}
        onChange={(event) => {
          onChange(event.target.value === OFF ? null : Number(event.target.value));
        }}
      >
        <option value={OFF}>{Copy.returnOff}</option>
        {returnOptions(value).map((days) => (
          <option key={days} value={days}>
            {copy.after(days)}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {copy.hint}
      </p>
    </div>
  );
}
