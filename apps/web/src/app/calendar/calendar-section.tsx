import { LoadError } from '../inbox/query-states';
import { useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { confirmThen, questionOf } from '@/components/ui/confirm-dialog';
import { Label } from '@/components/ui/label';
import {
  CalendarState,
  useCalendarStatus,
  useChooseCalendar,
  useConnectError,
  useConnectGoogle,
  useDisconnectGoogle,
  useOwnedCalendars,
  type CalendarStatus,
  type OwnedCalendar,
} from './calendar-api';
import { CalendarCopy as Copy } from './calendar-copy';
import { CalendarPitch } from './calendar-pitch';

const RETURN_PARAM = 'google';
const RETURN_OK = 'ok';
const REASON_PARAM = 'motivo';

/** Spec 05 / 10: connect Google Agenda, pick the calendar, see the status, disconnect. */
export function CalendarSection() {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.heading}</h2>
      <p className="text-sm text-muted-foreground">{Copy.intro}</p>
      <CalendarConnect />
    </section>
  );
}

/** Connect, choose and disconnect, without the heading (Meu consultório › Google Agenda). */
export function CalendarConnect() {
  const status = useCalendarStatus();
  return (
    <div className="grid gap-3">
      {status.data?.state !== CalendarState.connected && <ReturnNotice />}
      {status.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void status.refetch()} />
      )}
      {status.data && <Body status={status.data} />}
    </div>
  );
}

/** Google sends the user back with ?google=ok|erro. */
function ReturnNotice() {
  const params = new URLSearchParams(window.location.search);
  const result = params.get(RETURN_PARAM);
  if (!result) return null;
  if (result === RETURN_OK) return <p role="status">{Copy.returnedOk}</p>;
  return <ConnectFailure reason={params.get(REASON_PARAM) ?? ''} />;
}

/** Loading shows the generic line; the translated message and next step replace it. */
function ConnectFailure({ reason }: Readonly<{ reason: string }>) {
  const friendly = useConnectError(reason).data;
  return (
    <div role="alert" className="grid gap-1">
      <p>{friendly?.message ?? Copy.returnedFailed}</p>
      {friendly && <p className="text-sm text-muted-foreground">{friendly.action}</p>}
    </div>
  );
}

function Body({ status }: Readonly<{ status: CalendarStatus }>) {
  if (status.state === CalendarState.off) return <p>{Copy.off}</p>;
  if (status.state === CalendarState.notConnected)
    return <CalendarPitch action={<ConnectButton label={Copy.connect} />} />;
  if (status.state === CalendarState.connected) return <Connected name={status.calendarName} />;
  const reconnect = status.state === CalendarState.needsReconnect;
  return (
    <div className="grid gap-4 rounded-2xl bg-card p-6 shadow-card md:p-8">
      {reconnect ? (
        <>
          <p role="alert">{Copy.needsReconnect}</p>
          <ConnectButton label={Copy.reconnect} />
          <DisconnectButton />
        </>
      ) : (
        <>
          <p>{Copy.waiting}</p>
          <CalendarPicker status={status} />
        </>
      )}
    </div>
  );
}

/** Owner, 02/12/2026: once a calendar is chosen, only the result and the way out. */
function Connected({ name }: Readonly<{ name: string | null | undefined }>) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-card p-6 shadow-card md:p-8">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <CalendarCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="font-semibold">{Copy.connectedTitle}</p>
        <p className="text-sm text-muted-foreground">{Copy.connectedTo(name ?? '')}</p>
      </div>
      <DisconnectButton />
    </div>
  );
}

function ConnectButton({ label }: Readonly<{ label: string }>) {
  const connect = useConnectGoogle();
  return (
    <Button
      className="justify-self-start"
      pending={connect.isPending}
      onClick={() => {
        connect.mutate(undefined, { onError: () => notifyError(Copy.connectFailed) });
      }}
    >
      {label}
    </Button>
  );
}

function CalendarPicker({ status }: Readonly<{ status: CalendarStatus }>) {
  const owned = useOwnedCalendars(true);
  const choose = useChooseCalendar();
  const [picked, setPicked] = useState<string | null>(null);
  const list = owned.data?.calendars ?? [];
  if (owned.isPending) return null;
  if (list.length === 0) return <p>{Copy.noCalendars}</p>;
  const current = picked ?? list.find((one) => one.name === status.calendarName)?.id ?? '';
  return (
    <div className="grid gap-2">
      <Label htmlFor="calendar-pick">{Copy.chooseHeading}</Label>
      <CalendarSelect calendars={list} value={current} onChange={setPicked} />
      <p className="text-sm text-muted-foreground">{Copy.chooseHint}</p>
      <Button
        className="justify-self-start"
        disabled={!current}
        pending={choose.isPending}
        onClick={() => {
          choose.mutate(current, { onError: () => notifyError(Copy.saveFailed) });
        }}
      >
        {Copy.save}
      </Button>
    </div>
  );
}

function CalendarSelect({
  calendars,
  value,
  onChange,
}: Readonly<{ calendars: OwnedCalendar[]; value: string; onChange: (id: string) => void }>) {
  return (
    <select
      id="calendar-pick"
      className="h-11 rounded-md border bg-background px-3"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      <option value="" disabled>
        {Copy.chooseHeading}
      </option>
      {calendars.map((one) => (
        <option key={one.id} value={one.id}>
          {one.name}
        </option>
      ))}
    </select>
  );
}

function DisconnectButton() {
  const disconnect = useDisconnectGoogle();
  return (
    <Button
      variant="outline"
      className="justify-self-start"
      pending={disconnect.isPending}
      onClick={() => {
        confirmThen(
          {
            ...questionOf(Copy.disconnectConfirm),
            confirm: Copy.disconnectAction,
            destructive: true,
          },
          () => {
            disconnect.mutate(undefined, { onSuccess: () => toast.success(Copy.disconnected) });
          },
        );
      }}
    >
      {Copy.disconnect}
    </Button>
  );
}
