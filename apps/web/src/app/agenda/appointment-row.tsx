import { ChevronDown } from 'lucide-react';
import { formatPhone } from '@/lib/phone';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useState, type ReactNode } from 'react';
import { RiseItem } from '../screens/rise';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { commitOrRestore, useLeaving } from '@/components/ui/undo';
import { ChargeButton } from '../charges/charge-dialog';
import { AttendanceButtons } from '../customers/attendance-buttons';
import { appointmentStateLabel } from '../customers/customers-labels';
import { feedback } from '../setup/feedback';
import { AgendaCopy as Copy } from './agenda-copy';
import { dayOf, timeLabel } from './agenda-dates';
import { CalendarSync, CreatedBy, useCancel, type AppointmentItem } from './agenda-api';
import type { BookingTarget } from './booking-form';
import { ProfessionalTag } from './professional-controls';

const Status = { scheduled: 'scheduled', confirmed: 'confirmed' } as const;
const OPEN: readonly string[] = [Status.scheduled, Status.confirmed];

/** Already started and still without "Compareceu/Faltou": the row asks, in place. */
export const isUnmarkedPast = (item: AppointmentItem, now = Date.now()) =>
  OPEN.includes(item.status) && Date.parse(item.startsAt) < now;

interface RowProps {
  item: AppointmentItem;
  timezone: string;
  onMove: (target: BookingTarget) => void;
  /** Shown when the agenda mixes professionals. */
  professional?: string | undefined;
}

/** Patient, service and state; a tap opens remarcar and cancelar (spec 10, "Agenda"). */
export function AppointmentRow({ item, timezone, onMove, professional }: Readonly<RowProps>) {
  const [open, setOpen] = useState(false);
  const { gone, leave } = useLeaving();
  if (gone) return null;
  const unmarked = isUnmarkedPast(item);
  return (
    <RiseItem>
      <RowToggle
        item={item}
        timezone={timezone}
        professional={professional}
        open={open}
        onToggle={() => {
          setOpen(!open);
        }}
      />
      {unmarked && (
        <div className="px-4 pb-3">
          <AttendanceButtons appointmentId={item.id} />
        </div>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <Slide key="actions">
            <RowActions
              item={item}
              timezone={timezone}
              onMove={onMove}
              onCancel={(options) => {
                setOpen(false);
                leave(options);
              }}
            />
          </Slide>
        )}
      </AnimatePresence>
    </RiseItem>
  );
}

const SHUT = { height: 0, opacity: 0 };

/** The row's buttons slide open and shut with the panel's spring. */
function Slide({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <m.div
      className="overflow-hidden"
      initial={SHUT}
      animate={{ height: 'auto', opacity: 1 }}
      exit={SHUT}
    >
      {children}
    </m.div>
  );
}

interface ToggleProps extends Pick<RowProps, 'item' | 'timezone' | 'professional'> {
  open: boolean;
  onToggle: () => void;
}

function RowToggle({ item, timezone, professional, open, onToggle }: Readonly<ToggleProps>) {
  return (
    <button
      type="button"
      aria-expanded={open}
      className="flex min-h-[64px] w-full items-center gap-3 px-4 py-2 text-left"
      onClick={onToggle}
    >
      <span className="w-14 shrink-0 font-semibold tabular-nums">
        {timeLabel(item.startsAt, timezone)}
      </span>
      <RowText item={item} professional={professional} />
      <ChevronDown
        className={cn(
          'size-5 shrink-0 text-muted-foreground transition-transform',
          open && 'rotate-180',
        )}
        aria-hidden="true"
      />
    </button>
  );
}

function RowActions({
  item,
  timezone,
  onMove,
  onCancel,
}: Readonly<RowProps & { onCancel: ReturnType<typeof useLeaving>['leave'] }>) {
  const cancel = useCancel();
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-3">
      <Button
        variant="outline"
        onClick={() => {
          onMove({ kind: 'move', appointment: item, day: dayOf(item.startsAt, timezone) });
        }}
      >
        {Copy.reschedule}
      </Button>
      <ChargeButton
        contactId={item.contactId}
        appointment={{ id: item.id, serviceId: item.serviceId }}
      />
      <Button
        variant="destructive"
        pending={cancel.isPending}
        onClick={() => {
          // Desfazer instead of "Tem certeza?": the patient is only told once the toast closes.
          onCancel({
            message: Copy.cancelled,
            commit: (restore) => {
              commitOrRestore(() => cancel.mutateAsync(item.id), restore, feedback.onError);
            },
          });
        }}
      >
        {Copy.cancel}
      </Button>
    </div>
  );
}

/** Who, what, and the state on its own line so it is never cut off. */
function RowText({ item, professional }: Readonly<Pick<RowProps, 'item' | 'professional'>>) {
  const state = appointmentStateLabel(item);
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-semibold">
        {item.patientName ?? (item.patientPhone ? formatPhone(item.patientPhone) : Copy.noPatient)}
      </span>
      <span className="block truncate text-sm text-muted-foreground">{item.serviceName}</span>
      <span className="block text-sm text-pretty text-muted-foreground">
        {state} · {creatorLabel(item.createdBy)}
        {item.calendarSync === CalendarSync.failed && ` · ${Copy.notSynced}`}
      </span>
      {professional && <ProfessionalTag name={professional} />}
    </span>
  );
}

/** Who booked (H-83 adds the client's own link). */
function creatorLabel(createdBy: string): string {
  if (createdBy === CreatedBy.ai) return Copy.byAssistant;
  if (createdBy === CreatedBy.link) return Copy.byLink;
  return Copy.byYou;
}
