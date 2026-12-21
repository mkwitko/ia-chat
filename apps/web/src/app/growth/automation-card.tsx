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
import { editHere } from './auto-card-text';
import { EditTarget } from './edit-target';
import { AutoMessageCopy as TextCopy } from './auto-message-copy';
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
        <WhenSent card={card} />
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

/** H-212: which version goes when, so the 24 h rule is visible on every message that has a text. */
function WhenSent({ card }: Readonly<{ card: Card }>) {
  if (!card.texts?.length) return null;
  return (
    <ul className="grid gap-1 text-sm text-muted-foreground">
      <li>
        <strong className="font-medium text-foreground">{TextCopy.inside}:</strong>{' '}
        {card.own ? TextCopy.insideOwn : TextCopy.insideDefault}
        {card.buttons && `. ${TextCopy.buttons(card.buttons)}`}
      </li>
      <li>
        <strong className="font-medium text-foreground">{TextCopy.outside}:</strong>{' '}
        {card.outside === null ? TextCopy.outsideNone : TextCopy.outsideStandard}
      </li>
    </ul>
  );
}

function Footer({ card }: Readonly<{ card: Card }>) {
  if (card.control.kind === ControlKind.locked)
    return (
      <Button asChild variant="outline" className="justify-self-start">
        <Link to={Route.billing}>{Copy.seePlans}</Link>
      </Button>
    );
  const texts = card.texts ?? [];
  if (!card.edit && texts.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {texts.map(({ kind, to }) => (
        <Button key={kind} asChild variant="outline" className="justify-self-start">
          <Link to={to}>
            {texts.length === 1 ? TextCopy.editText : TextCopy.editTextOf(TextCopy.labels[kind])}
          </Link>
        </Button>
      ))}
      {card.texts?.length ? (
        <Button asChild variant="ghost" className="justify-self-start">
          <Link to={editHere(EditTarget.after24h)}>{TextCopy.after24.see}</Link>
        </Button>
      ) : null}
      {card.edit && (
        <Button asChild variant="outline" className="justify-self-start">
          <Link to={card.edit}>{Copy.edit}</Link>
        </Button>
      )}
    </div>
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
