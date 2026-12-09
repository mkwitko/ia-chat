import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Chip, ChipGroup } from '../customers/customer-preferences';
import { PreferencesCopy } from '../customers/preferences-copy';
import { feedback } from '../setup/feedback';
import { useEditWaitlist } from './agenda-api';
import { toggled, type WaitlistItem, type WaitlistPeriod } from './waitlist-model';

// H-171: the owner changes the periods and days a waiting client accepts; none marked is any.

const Copy = defineMessages({
  [Locale.ptBR]: {
    hint: 'Nenhum marcado: aceita qualquer um.',
    save: 'Salvar',
    cancel: 'Cancelar',
    saved: 'Salvo.',
  },
  [Locale.enUS]: {},
});

const PERIODS: readonly WaitlistPeriod[] = ['morning', 'afternoon', 'evening'];

export function WaitlistEdit({
  item,
  onDone,
}: Readonly<{ item: WaitlistItem; onDone: () => void }>) {
  const edit = useEditWaitlist();
  const [periods, setPeriods] = useState(item.periods);
  const [weekdays, setWeekdays] = useState(item.weekdays);
  return (
    <form
      className="mt-2 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        edit.mutate(
          { id: item.id, periods, weekdays },
          {
            onSuccess: () => {
              toast.success(Copy.saved);
              onDone();
            },
            onError: feedback.onError,
          },
        );
      }}
    >
      <AcceptsChips
        periods={periods}
        weekdays={weekdays}
        onPeriods={setPeriods}
        onWeekdays={setWeekdays}
      />
      <SaveButtons pending={edit.isPending} onCancel={onDone} />
    </form>
  );
}

interface ChipsProps {
  periods: WaitlistPeriod[];
  weekdays: number[];
  onPeriods: (periods: WaitlistPeriod[]) => void;
  onWeekdays: (weekdays: number[]) => void;
}

function AcceptsChips({ periods, weekdays, onPeriods, onWeekdays }: Readonly<ChipsProps>) {
  return (
    <>
      <ChipGroup legend={PreferencesCopy.periodLegend} hint={Copy.hint}>
        {PERIODS.map((period) => (
          <Chip
            key={period}
            on={periods.includes(period)}
            onClick={() => {
              onPeriods(toggled(periods, period));
            }}
          >
            {PreferencesCopy.periods[period]}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup legend={PreferencesCopy.weekdaysLegend}>
        {PreferencesCopy.weekdays.map((label, day) => (
          <Chip
            key={label}
            on={weekdays.includes(day)}
            label={PreferencesCopy.weekdayNames[day]}
            onClick={() => {
              onWeekdays(toggled(weekdays, day).toSorted((a, b) => a - b));
            }}
          >
            {label}
          </Chip>
        ))}
      </ChipGroup>
    </>
  );
}

function SaveButtons({ pending, onCancel }: Readonly<{ pending: boolean; onCancel: () => void }>) {
  return (
    <div className="flex gap-2">
      <Button type="submit" pending={pending}>
        {Copy.save}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {Copy.cancel}
      </Button>
    </div>
  );
}
