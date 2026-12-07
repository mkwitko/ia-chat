import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { FeatureKey, useFeatureOn } from '../features/features-api';
import { feedback } from '../setup/feedback';
import { TextField } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { AvailabilityCopy as Copy } from './agenda-copy';
import { minuteToTime, timeToMinute } from './agenda-dates';
import { useAvailability, useSaveDailySummaryTime } from './agenda-api';

/** H-108: the time of the morning "Seu dia" notification (Conta › Avisos); on and off is in Recursos. */
export function DailySummary() {
  const on = useFeatureOn(FeatureKey.dailySummary);
  const minute = useAvailability().data?.dailySummaryMinute;
  if (minute === undefined) return null;
  return on ? <DailyForm minute={minute} /> : <DailyOff />;
}

function DailyOff() {
  return (
    <div className="grid gap-1">
      <h3 className="text-base font-semibold">{Copy.dailyHeading}</h3>
      <p className="text-sm text-muted-foreground">{Copy.dailyOff}</p>
      <Link to={Route.accountFeatures} className="min-h-11 py-2 text-sm font-semibold underline">
        {Copy.dailyTurnOn}
      </Link>
    </div>
  );
}

function DailyForm({ minute }: Readonly<{ minute: number }>) {
  const [time, setTime] = useState(minuteToTime(minute));
  const save = useSaveDailySummaryTime();
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(timeToMinute(time), feedback);
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-base font-semibold">{Copy.dailyHeading}</h3>
        <p className="text-sm text-muted-foreground">{Copy.dailyIntro}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <TextField
            id="daily-summary-time"
            label={Copy.summaryTime}
            type="time"
            required
            value={time}
            onChange={setTime}
          />
        </div>
        <Button type="submit" variant="outline" pending={save.isPending} disabled={!time}>
          {CommonCopy.save}
        </Button>
      </div>
    </form>
  );
}
