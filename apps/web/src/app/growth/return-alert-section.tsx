import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChoicePills } from '../screens/choice-pills';
import { feedback } from '../setup/feedback';
import { useSaveReturnAlert, type ReturnAlertView } from './growth-api';
import { GrowthCopy } from './growth-copy';

const Copy = GrowthCopy.returnAlert;
const ONE_MONTH = 30;
const TWO_MONTHS = 60;
const THREE_MONTHS = 90;
const SIX_MONTHS = 180;
const DAY_CHOICES = [ONE_MONTH, TWO_MONTHS, THREE_MONTHS, SIX_MONTHS];

/** H-104: the days after the last visit, one for the whole business; on/off is on the card. */
export function ReturnAlertSection({ view }: Readonly<{ view: ReturnAlertView }>) {
  const save = useSaveReturnAlert();
  const [days, setDays] = useState(view.days);
  const options = [...new Set([...DAY_CHOICES, view.days])].sort((a, b) => a - b);
  return (
    <form
      className="grid content-start gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      aria-label={Copy.heading}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ days }, feedback);
      }}
    >
      <p className="text-sm text-muted-foreground">{Copy.hint}</p>
      <ChoicePills
        name="growth-return-days"
        legend={Copy.label}
        options={options.map((value) => ({ value, label: Copy.days(value) }))}
        value={days}
        onChange={setDays}
      />
      <Button
        type="submit"
        className="justify-self-start"
        pending={save.isPending}
        disabled={days === view.days}
      >
        {Copy.save}
      </Button>
    </form>
  );
}
