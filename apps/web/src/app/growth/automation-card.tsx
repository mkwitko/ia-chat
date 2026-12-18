import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { MessagePreview } from '../account-settings/notice-card';
import { PLAN_LABEL } from '../billing/billing-copy';
import { useSaveFeature, type FeatureKey } from '../features/features-api';
import { notifySaveError } from '../setup/feedback';
import { RiseItem } from '../screens/rise';
import { AutomationArt } from './automation-art';
import { AutomationCopy as Copy } from './automation-copy';
import { ControlKind, type AutomationCard as Card, type Control } from './automation-model';

/** One automatic message: drawing, when it goes out, on/off, the text the client reads. */
export function AutomationCard({ card, index }: Readonly<{ card: Card; index: number }>) {
  const locked = card.control.kind === ControlKind.locked;
  return (
    <RiseItem
      index={index}
      className="grid h-full grid-rows-[auto_auto_1fr_auto] gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6"
    >
      <span className="justify-self-center">
        <AutomationArt art={card.key} muted={locked} />
      </span>
      <Heading card={card} />
      <div className={cn('grid content-start gap-3', locked && 'opacity-60')}>
        {card.warning && !locked && <p className="text-sm font-medium">{card.warning}</p>}
        <MessagePreview label={Copy.example} text={card.preview} />
      </div>
      <Footer card={card} />
    </RiseItem>
  );
}

function Heading({ card }: Readonly<{ card: Card }>) {
  const { control } = card;
  return (
    <div className="grid gap-1">
      <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        {card.title}
        <StatePill control={control} />
      </h3>
      <p className="text-sm text-muted-foreground">{card.when}</p>
      {control.kind === ControlKind.status && control.feature && (
        <FeatureSwitch feature={control.feature} on={control.on} title={card.title} />
      )}
    </div>
  );
}

const PILL = 'rounded-full px-2 py-0.5 text-xs font-medium';
const PILL_ON = 'bg-jade-soft text-jade-ink';
const PILL_OFF = 'bg-muted text-muted-foreground';

function StatePill({ control }: Readonly<{ control: Control }>) {
  switch (control.kind) {
    case ControlKind.always:
      return <span className={cn(PILL, PILL_ON)}>{Copy.always}</span>;
    case ControlKind.status:
      return (
        <span className={cn(PILL, control.on ? PILL_ON : PILL_OFF)}>
          {control.on ? Copy.on : Copy.off}
        </span>
      );
    case ControlKind.locked:
      return (
        <span className={cn(PILL, PILL_OFF)}>
          {Copy.planTag(PLAN_LABEL[control.plan] ?? control.plan)}
        </span>
      );
    default: {
      const never: never = control;
      return never;
    }
  }
}

function Footer({ card }: Readonly<{ card: Card }>) {
  const to = card.control.kind === ControlKind.locked ? Route.billing : card.edit;
  if (!to) return null;
  return (
    <Button asChild variant="outline" className="justify-self-start">
      <Link to={to}>{card.control.kind === ControlKind.locked ? Copy.seePlans : Copy.edit}</Link>
    </Button>
  );
}

/** On or off in place: no trip to another screen to switch a message. */
function FeatureSwitch({
  feature,
  on,
  title,
}: Readonly<{ feature: FeatureKey; on: boolean; title: string }>) {
  const save = useSaveFeature();
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input
        type="checkbox"
        role="switch"
        className="size-5 accent-primary"
        aria-label={title}
        checked={on}
        disabled={save.isPending}
        onChange={(event) => {
          save.mutate({ feature, enabled: event.target.checked }, { onError: notifySaveError });
        }}
      />
      {on ? Copy.on : Copy.off}
    </label>
  );
}
