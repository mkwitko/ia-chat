import {
  BellRing,
  CalendarCheck,
  CalendarX,
  ChevronRight,
  ClipboardList,
  Clock,
  Hourglass,
  MessageCircle,
  Repeat,
  ShieldAlert,
  Smile,
  Star,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { PLAN_LABEL } from '../billing/billing-copy';
import { AutomationCopy as Copy } from './automation-copy';
import { Automation, ControlKind, type AutomationCard, type Control } from './automation-model';
import { CardSwitch } from './card-switch';

const ICONS: Record<Automation, LucideIcon> = {
  [Automation.confirmation]: CalendarCheck,
  [Automation.anamnesisLink]: ClipboardList,
  [Automation.reminder]: BellRing,
  [Automation.reminderNear]: Clock,
  [Automation.riskReminder]: ShieldAlert,
  [Automation.noShow]: CalendarX,
  [Automation.reviewRequest]: Star,
  [Automation.satisfaction]: Smile,
  [Automation.returnAlert]: Repeat,
  [Automation.followUp]: MessageCircle,
  [Automation.waitlistOffer]: Hourglass,
  [Automation.reactivation]: UserPlus,
};

const LINK =
  'flex min-w-0 items-start gap-3 rounded-xl p-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const PILL = 'rounded-full px-2.5 py-1 text-xs font-medium';
const LIT = 'bg-jade-soft text-jade-ink';
const DIM = 'bg-muted text-muted-foreground';

const BOLD_MARK = /\*/g;
/** One line of the text: without WhatsApp's bold marks; the row cuts the rest. */
const excerpt = (text: string) => text.replace(BOLD_MARK, '');

/** One message: what it is, when it goes and how it starts. The row opens it; the switch is beside. */
export function AutomationRow({ card }: Readonly<{ card: AutomationCard }>) {
  const { control, title } = card;
  const on = control.kind === ControlKind.status && control.on;
  const Icon = ICONS[card.key];
  return (
    <li className="grid gap-x-3 p-2 md:grid-cols-[minmax(0,1fr)_9rem] md:items-center md:p-3">
      <Link to={card.to} className={LINK}>
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl', on ? LIT : DIM)}>
          <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="text-base font-medium">{title}</span>
          <span className="text-sm text-muted-foreground">{card.when}</span>
          {card.warning ? (
            <span className="text-sm font-medium">{card.warning}</span>
          ) : (
            <span className="truncate text-sm text-muted-foreground">
              “{excerpt(card.preview)}”
            </span>
          )}
        </span>
        <ChevronRight
          className="size-4 shrink-0 self-center text-muted-foreground"
          aria-hidden="true"
        />
      </Link>
      <div className="pl-16 empty:hidden md:pl-0">
        <RowControl control={control} title={title} />
      </div>
    </li>
  );
}

/** The switch, the plan that has it, or "off" when the switch is elsewhere (the reminders share one). */
export function RowControl({ control, title }: Readonly<{ control: Control; title: string }>) {
  if (control.kind === ControlKind.locked)
    return (
      <span className={cn(PILL, DIM)}>
        {Copy.planTag(PLAN_LABEL[control.plan] ?? control.plan)}
      </span>
    );
  if (control.target) return <CardSwitch target={control.target} on={control.on} title={title} />;
  if (control.on) return null;
  return <span className={cn(PILL, DIM)}>{Copy.off}</span>;
}
