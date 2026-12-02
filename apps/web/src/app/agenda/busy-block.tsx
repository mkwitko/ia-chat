import { CalendarDays } from 'lucide-react';
import { Popover } from 'radix-ui';
import { AgendaCopy as Copy } from './agenda-copy';
import { timeLabel } from './agenda-dates';
import type { GoogleBusyItem } from './agenda-api';
import { eventColorStyle } from './google-colors';

/**
 * One Google event in the week grid (owner, 02/12/2026): a block in the event's Google colour with
 * its title; a press
 * opens a small card with the title, the time and where it comes from.
 */
export function BusyBlock({
  item,
  timezone,
}: Readonly<{ item: GoogleBusyItem; timezone: string }>) {
  const title = item.title ?? Copy.busyShort;
  const span = `${timeLabel(item.startsAt, timezone)} – ${timeLabel(item.endsAt, timezone)}`;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          title={`${span} · ${title}`}
          style={eventColorStyle(item.color)}
          className="h-full w-full overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left text-xs leading-tight font-medium text-foreground transition-[filter] hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          <span className="line-clamp-3">{title}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <BusyCard item={item} span={span} />
      </Popover.Portal>
    </Popover.Root>
  );
}

function BusyCard({ item, span }: Readonly<{ item: GoogleBusyItem; span: string }>) {
  return (
    <Popover.Content
      side="right"
      align="start"
      sideOffset={6}
      collisionPadding={12}
      className="fade-in z-50 grid w-64 gap-2 rounded-2xl bg-popover p-4 text-sm shadow-card"
    >
      <p className="flex items-start gap-2 font-semibold text-pretty">
        <span
          aria-hidden="true"
          className="mt-1.5 size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: eventColorStyle(item.color).borderLeftColor }}
        />
        {item.title ?? Copy.googleBusy}
      </p>
      <p className="tabular-nums">{span}</p>
      <p className="flex items-center gap-2 text-muted-foreground">
        <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
        {Copy.fromGoogle}
      </p>
    </Popover.Content>
  );
}
