import { AlarmClock, Check, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FeatureSwitches } from '../features/feature-switch';
import { FeatureKey } from '../features/features-api';
import { MessagePreview, NoticeCard } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';
import { MAX_REMINDERS, offsetLabel, reminderChoices, toggleOffset } from './reminder-presets';
import { useSaveReminders, type RemindersView } from './reminders-api';

const CHIP =
  'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';
const ON = 'border-transparent bg-primary text-primary-foreground';
const OFF = 'border-input bg-card hover:bg-muted';

const EXTRA_REMINDERS = [FeatureKey.noShowRiskReminder, FeatureKey.reminderButtons] as const;

function countHint(count: number): string {
  if (count === 0) return Copy.reminders.none;
  return count >= MAX_REMINDERS ? Copy.reminders.full : '';
}

/** RF-47: up to three reminders, picked as chips; each tap saves at once. */
export function RemindersCard({ view, index }: Readonly<{ view: RemindersView; index: number }>) {
  const save = useSaveReminders();
  const offsets = save.isPending ? save.variables : view.offsetsMinutes;
  const full = offsets.length >= MAX_REMINDERS;
  return (
    <NoticeCard
      icon={AlarmClock}
      title={Copy.reminders.heading}
      body={Copy.reminders.body}
      index={index}
      className="md:col-span-2"
    >
      <div className="flex flex-wrap gap-2">
        {reminderChoices(offsets).map(({ minutes, on }) => (
          <button
            key={minutes}
            type="button"
            aria-pressed={on}
            disabled={!on && full}
            className={cn(CHIP, on ? ON : OFF)}
            onClick={() => {
              save.mutate(toggleOffset(offsets, minutes));
            }}
          >
            {on && <Check className="size-4" aria-hidden="true" />}
            {offsetLabel(minutes)}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {countHint(offsets.length)}
      </p>
      {offsets.length > 0 && <Previews view={view} several={offsets.length > 1} />}
      <Extras />
    </NoticeCard>
  );
}

function Extras() {
  return (
    <>
      <FeatureSwitches features={EXTRA_REMINDERS} />
      <p className="flex gap-2 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {Copy.reminders.cost}
      </p>
    </>
  );
}

function Previews({ view, several }: Readonly<{ view: RemindersView; several: boolean }>) {
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">{Copy.reminders.example}</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <MessagePreview label={Copy.reminders.previewFirst} text={view.preview.first} />
        {several && <MessagePreview label={Copy.reminders.previewNear} text={view.preview.near} />}
      </div>
    </div>
  );
}
