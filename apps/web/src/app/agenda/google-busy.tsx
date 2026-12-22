import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { AgendaCopy as Copy } from './agenda-copy';
import { timeLabel } from './agenda-dates';
import { Path, type AgendaView, type GoogleBusyItem } from './agenda-api';
import { LinkCopy } from './link-copy';
import { LinkEventSheet } from './link-event-sheet';
import { ProfessionalTag } from './professional-controls';

// Spec 10, "Agenda": what the professional booked in Google shows with the event's title
// (owner, 02/12/2026), or "ocupado" when Google gives none. Its own call, so a slow or disconnected Google never holds the agenda.

const BUSY_PATH = '/api/agenda/google-busy';
const FRESH_MS = 60_000;

/** Under the agenda's key: a booking reloads it along with the agenda. */
const useGoogleBusy = (from: string | undefined, days: number) =>
  useQuery({
    queryKey: [Path.agenda, BUSY_PATH, from, days],
    queryFn: () =>
      api<{ busy: GoogleBusyItem[] }>(
        `${BUSY_PATH}?${new URLSearchParams({ from: from ?? '', days: String(days) })}`,
      ),
    enabled: Boolean(from),
    staleTime: FRESH_MS,
    retry: false,
  });

/** The agenda with the busy blocks of the same range; none while loading or after a failure. */
export function useWithBusy(agenda: AgendaView | undefined, days: number) {
  const busy = useGoogleBusy(agenda?.from, days).data?.busy;
  return agenda && { ...agenda, googleBusy: busy ?? [] };
}

interface BusyRowProps {
  item: GoogleBusyItem;
  timezone: string;
  professional?: string | undefined;
}

/** Muted: the time is taken in Google, with what took it; a titled event can be linked (H-224). */
export function GoogleBusyRow({ item, timezone, professional }: Readonly<BusyRowProps>) {
  const [linking, setLinking] = useState(false);
  return (
    <li className="flex min-h-[48px] items-center gap-3 bg-muted/50 px-4 py-2 text-sm text-muted-foreground">
      <span className="w-14 shrink-0 tabular-nums">{timeLabel(item.startsAt, timezone)}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{item.title ?? Copy.googleBusy}</span>
        <span className="block text-xs tabular-nums">
          {Copy.busyUntil(timeLabel(item.endsAt, timezone))}
        </span>
        {professional && <ProfessionalTag name={professional} />}
      </span>
      {item.eventId && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setLinking(true);
            }}
          >
            {LinkCopy.action}
          </Button>
          <LinkEventSheet item={item} open={linking} onOpenChange={setLinking} />
        </>
      )}
    </li>
  );
}
