import { SlotPicker } from '../../agenda/slot-picker';
import { TemplateCopy as Copy } from './template-copy';
import { slotOf, slotValue } from './template-model';
import type { Field, SlotSearch } from './template-types';

export type SlotsAt = SlotSearch & { timezone: string };

interface SlotFieldProps {
  field: Field;
  value: string;
  slots: SlotsAt | undefined;
  onChange: (value: string) => void;
}

/** H-291: the free times of the real agenda, as in the booking form. */
export function SlotField({ field, value, slots, onChange }: Readonly<SlotFieldProps>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{field.label}</legend>
      {slots?.day && slots.serviceId ? (
        <SlotPicker
          {...slots}
          value={slotOf(value)}
          onChange={(slot) => {
            onChange(slotValue(slot));
          }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{Copy.chooseDay}</p>
      )}
    </fieldset>
  );
}
