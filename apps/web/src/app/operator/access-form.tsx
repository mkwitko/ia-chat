import { useState } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { AreaField, FormActions } from '../setup/fields';
import { useRequestAccess } from './access-api';
import { AccessCopy as Copy, MAX_REASON_LENGTH, MIN_REASON_LENGTH } from './access-copy';
import { Select } from './operator-select';

/** The durations on offer; the API accepts any whole hour up to 24 (RN-35). */
const HourChoice = { one: 1, two: 2, four: 4, eight: 8, day: 24 } as const;
const HOUR_CHOICES = Object.values(HourChoice);
const DEFAULT_HOURS = String(HourChoice.four);
const HOUR_OPTIONS = HOUR_CHOICES.map((h) => ({
  value: String(h),
  label: Copy.form.hoursOption(h),
}));

/** One task: why, and for how long. The reason counts its characters; the hours are a short list. */
export function AccessForm({ tenantId }: Readonly<{ tenantId: string }>) {
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState(DEFAULT_HOURS);
  const request = useRequestAccess();
  const callbacks = {
    onSuccess: () => {
      setReason('');
      toast.success(Copy.form.granted);
    },
    onError: () => notifyError(Copy.form.failed),
  };
  const longEnough = reason.trim().length >= MIN_REASON_LENGTH;
  return (
    <form
      className="grid gap-3 md:max-w-xl"
      onSubmit={(event) => {
        event.preventDefault();
        request.mutate({ tenantId, reason: reason.trim(), hours: Number(hours) }, callbacks);
      }}
    >
      <h3 className="font-semibold">{Copy.form.heading}</h3>
      <ReasonField value={reason} onChange={setReason} />
      <Select
        id="operator-hours"
        label={Copy.form.hours}
        value={hours}
        options={HOUR_OPTIONS}
        onChange={setHours}
      />
      <FormActions
        pending={request.isPending}
        disabled={!longEnough}
        saveLabel={Copy.form.submit}
      />
    </form>
  );
}

function ReasonField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (value: string) => void }>) {
  return (
    <div className="grid gap-1">
      <AreaField
        id="operator-reason"
        label={Copy.form.reason}
        hint={Copy.form.reasonHint}
        value={value}
        onChange={onChange}
        maxLength={MAX_REASON_LENGTH}
      />
      <p className="text-right text-xs tabular-nums text-muted-foreground" aria-live="polite">
        {Copy.form.count(value.length)}
      </p>
    </div>
  );
}
