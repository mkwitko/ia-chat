import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FAILURE_KINDS, type FailureKind } from './learn-api';
import { FailureCopy, LearnCopy as Copy } from './learn-copy';

// H-79: the fields of the learning dialog.

const NO_REASON = '';

export function Field(
  props: Readonly<{ id: string; label: string; value: string; onChange: (v: string) => void }>,
) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Textarea
        id={props.id}
        value={props.value}
        className="min-h-20"
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    </div>
  );
}

export function ReasonField({
  value,
  onChange,
}: Readonly<{ value: FailureKind | null; onChange: (v: FailureKind) => void }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="learn-reason">{Copy.reason}</Label>
      <select
        id="learn-reason"
        value={value ?? NO_REASON}
        className="h-11 rounded-lg border border-input bg-card px-3 text-base"
        onChange={(event) => {
          const picked = FAILURE_KINDS.find((kind) => kind === event.target.value);
          if (picked) onChange(picked);
        }}
      >
        <option value={NO_REASON} disabled>
          {Copy.pickReason}
        </option>
        {FAILURE_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {FailureCopy[kind]}
          </option>
        ))}
      </select>
    </div>
  );
}
