import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { SelectField } from '../customers/select-field';
import { feedback } from '../setup/feedback';
import { Path, useAvailability } from './agenda-api';
import { SlotStepCopy as Copy } from './slot-step-copy';

const FOLLOW_DURATION = 0;
const SLOT_STEP_PATH = '/api/agenda/slot-step';
const PUT = 'PUT';
const QUARTER = 15;
const THIRD = 20;
const HALF = 30;
const HOUR = 60;
const STEPS = [QUARTER, THIRD, HALF, HOUR];

function useSaveSlotStep() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (minutes: number) => api(SLOT_STEP_PATH, { method: PUT, body: { minutes } }),
    onSuccess: () =>
      Promise.all(
        [Path.availability, Path.agenda].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      ),
  });
}

/** H-226: how often a start is offered; saves as soon as it changes. */
export function SlotStep() {
  const step = useAvailability().data?.slotStartStepMinutes;
  const save = useSaveSlotStep();
  if (step === undefined) return null;
  return (
    <section className="grid gap-1">
      <SelectField
        id="slot-step"
        label={Copy.label}
        value={String(step)}
        onChange={(value) => {
          save.mutate(Number(value), feedback);
        }}
      >
        <option value={FOLLOW_DURATION}>{Copy.followDuration}</option>
        {STEPS.map((minutes) => (
          <option key={minutes} value={minutes}>
            {Copy.minutes(minutes)}
          </option>
        ))}
      </SelectField>
      <p className="text-sm text-muted-foreground">{Copy.hint}</p>
    </section>
  );
}
