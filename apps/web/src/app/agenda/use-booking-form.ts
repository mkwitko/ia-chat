import { labelOf } from '@/i18n/messages';
import { useState } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { AgendaCopy } from './agenda-copy';
import {
  useBook,
  useReschedule,
  type AppointmentItem,
  type PatientChoice,
  type Slot,
} from './agenda-api';

export const BookingKind = { new: 'new', move: 'move' } as const;

export type BookingTarget =
  | { kind: typeof BookingKind.new; day: string; professionalId?: string }
  | { kind: typeof BookingKind.move; appointment: AppointmentItem; day: string };

function errorText(error: Error): string {
  const known =
    error instanceof ApiError && error.code ? labelOf(AgendaCopy.errors, error.code) : undefined;
  return known ?? AgendaCopy.failed;
}

function outcome(onClose: () => void, onFailure: () => void) {
  return (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      onClose();
    },
    onError: (error: Error) => {
      notifyError(errorText(error));
      onFailure();
    },
  });
}

/** Service, day and slot: changing the service or the day drops the slot already picked. */
function useWhen(initialServiceId: string) {
  const [serviceId, setServiceId] = useState(initialServiceId);
  /** The day the professional tapped; null lets the strip open on the first day with slots. */
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  return {
    service: {
      id: serviceId,
      set: (id: string) => {
        setServiceId(id);
        setDay(null);
        setSlot(null);
      },
    },
    day: {
      value: day,
      set: (next: string) => {
        setDay(next);
        setSlot(null);
      },
    },
    slot: { value: slot, set: setSlot },
  };
}

/**
 * State of the booking form: new (patient, service, day, slot) or move (day, slot).
 * One idempotency key per form, so a double tap books once.
 */
export function useBookingForm({
  target,
  onClose,
}: {
  target: BookingTarget;
  onClose: () => void;
}) {
  const moving = target.kind === BookingKind.move;
  const [key] = useState(() => crypto.randomUUID());
  const [patient, setPatient] = useState<PatientChoice | null>(null);
  const when = useWhen(moving ? target.appointment.serviceId : '');
  const book = useBook();
  const move = useReschedule();
  const slot = when.slot.value;
  const serviceId = when.service.id;
  const done = outcome(onClose, () => {
    when.slot.set(null);
  });
  const submit = () => {
    if (!slot) return;
    const { startsAt, professionalId } = slot;
    if (moving)
      move.mutate({ id: target.appointment.id, key, startsAt }, done(AgendaCopy.rescheduled));
    else if (patient)
      book.mutate({ key, serviceId, startsAt, professionalId, patient }, done(AgendaCopy.booked));
  };
  return {
    ...when,
    moving,
    /** A move stays with the same professional; a new booking follows the Agenda filter. */
    professionalId: moving ? target.appointment.professionalId : target.professionalId,
    ready: Boolean(slot && serviceId && (moving || patient)),
    pending: book.isPending || move.isPending,
    patient: { set: setPatient },
    submit,
  };
}
