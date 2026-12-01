import { CircleCheck } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { conversationPath } from '@/routes';
import { dayOf, shortDay, timeLabel } from '../agenda/agenda-dates';
import { AttendanceButtons } from '../customers/attendance-buttons';
import { displayName, previewOf } from '../inbox/conversation-row';
import { HandoffChip } from '../inbox/handoff-chip';
import { HandoffReason, type ConversationSummary } from '../inbox/inbox-api';
import { HandoffCopy } from '../inbox/inbox-copy';
import { StateBadge } from '../inbox/state-badge';
import type { HomeAppointment } from './home-api';
import { HomeCopy } from './home-copy';
import { NextKind, type NextAction } from './next-action';
import { StatusCard } from './status-card';

const Copy = HomeCopy.next;
const CARD = 'mx-4 mb-6 grid gap-5 rounded-3xl bg-card p-5 shadow-card sm:p-6 md:mx-0';

/** Início's one "next thing to do" (owner, 30/11/2026): everything else waits below it. */
export function NextActionCard({
  next,
  timezone,
  others,
}: Readonly<{ next: NextAction; timezone: string; others: number }>) {
  switch (next.kind) {
    case NextKind.conversation:
      return <ConversationNext item={next.item} more={others} />;
    case NextKind.status:
      return <StatusCard status={next.status} />;
    case NextKind.toMark:
      return <ToMarkNext item={next.item} timezone={timezone} />;
    case NextKind.none:
      return <AllClear />;
    default:
      return next satisfies never;
  }
}

function ConversationNext({ item, more }: Readonly<{ item: ConversationSummary; more: number }>) {
  const urgent = item.handoffReason === HandoffReason.urgent;
  return (
    <section
      aria-label={Copy.label}
      className={cn(CARD, urgent ? 'bg-danger-soft ring-2 ring-danger' : 'bg-attention-soft')}
    >
      <div className="grid gap-2">
        <div>
          {item.handoffReason ? (
            <HandoffChip reason={item.handoffReason} />
          ) : (
            <StateBadge state={item.state} />
          )}
        </div>
        <h2 className="text-xl text-pretty">{displayName(item)}</h2>
        <p className="line-clamp-2 text-muted-foreground">{previewOf(item.lastMessage)}</p>
        {item.handoffReason && <p className="text-sm">{HandoffCopy[item.handoffReason].told}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* Urgency's CTA in full red (text in --surface): a pale ink pill on the dark red read as off. */}
        <Button
          asChild
          className={cn('w-full sm:w-auto', urgent && 'bg-danger text-card hover:bg-danger/90')}
        >
          <Link to={conversationPath(item.id)}>{Copy.openConversation}</Link>
        </Button>
        {more > 0 && <p className="text-sm text-muted-foreground">{Copy.more(more)}</p>}
      </div>
    </section>
  );
}

function ToMarkNext({ item, timezone }: Readonly<{ item: HomeAppointment; timezone: string }>) {
  return (
    <section aria-label={Copy.label} className={CARD}>
      <div className="grid gap-1">
        <h2 className="text-lg text-pretty">{HomeCopy.toMarkHeading}</h2>
        <p className="font-semibold text-pretty">{item.patientName ?? HomeCopy.noPatient}</p>
        <p className="text-muted-foreground tabular-nums">
          {shortDay(dayOf(item.startsAt, timezone))} {timeLabel(item.startsAt, timezone)} ·{' '}
          {item.serviceName}
        </p>
      </div>
      <AttendanceButtons appointmentId={item.id} />
    </section>
  );
}

function AllClear() {
  return (
    <section aria-label={Copy.label} className={CARD}>
      <h2 className="flex items-start gap-2.5 text-lg">
        <CircleCheck className="mt-1 size-5 shrink-0 text-ok" aria-hidden="true" />
        <span className="text-pretty">{HomeCopy.allClear}</span>
      </h2>
    </section>
  );
}
