import { labelOf } from '@/i18n/messages';
import { useState } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { confirmAction } from '@/components/ui/confirm-dialog';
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

export function errorText(error: Error): string {
  const known =
    error instanceof ApiError && error.code ? labelOf(AgendaCopy.errors, error.code) : undefined;
  return known ?? AgendaCopy.failed;
}

/** H-131: the slot is held for a waitlist client; the professional may book over it. */
const SLOT_HELD = 'horario_reservado';
const isHeld = (error: Error) => error instanceof ApiError && error.code === SLOT_HELD;

interface Outcome {
  onClose: () => void;
  onFailure: () => void;
  /** Called again with the hold overridden, after the professional confirms. */
  retry: () => void;
}

function outcome({ onClose, onFailure, retry }: Outcome) {
  return (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      onClose();
    },
    onError: (error: Error) => {
      if (!isHeld(error)) {
        notifyError(errorText(error));
        onFailure();
        return;
      }
      void confirmAction(AgendaCopy.held).then((goOn) => {
        if (goOn) retry();
        else onFailure();
      });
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

interface SendArgs {
  target: BookingTarget;
  key: string;
  onClose: () => void;
  onFailure: () => void;
  /** What to book; null while the form is incomplete. */
  order: { slot: Slot; serviceId: string; patient: PatientChoice | null } | null;
}

/** Books or moves; a slot held for the waitlist asks first, then goes on over the hold (H-131). */
function useSend({ target, key, onClose, onFailure, order }: SendArgs) {
  const book = useBook();
  const move = useReschedule();
  const send = (overrideHold: boolean) => {
    if (!order) return;
    const { startsAt, professionalId } = order.slot;
    const done = outcome({
      onClose,
      onFailure,
      retry: () => {
        send(true);
      },
    });
    const base = { key, startsAt, ...(overrideHold && { overrideHold }) };
    if (target.kind === BookingKind.move)
      move.mutate({ id: target.appointment.id, ...base }, done(AgendaCopy.rescheduled));
    else if (order.patient)
      book.mutate(
        { ...base, serviceId: order.serviceId, professionalId, patient: order.patient },
        done(AgendaCopy.booked),
      );
  };
  return {
    submit: () => {
      send(false);
    },
    pending: book.isPending || move.isPending,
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
  const slot = when.slot.value;
  const serviceId = when.service.id;
  const { submit, pending } = useSend({
    target,
    key,
    onClose,
    onFailure: () => {
      when.slot.set(null);
    },
    order: slot && (moving || patient) ? { slot, serviceId, patient } : null,
  });
  return {
    ...when,
    moving,
    movingId: moving ? target.appointment.id : undefined,
    /** A move stays with the same professional; a new booking follows the Agenda filter. */
    professionalId: moving ? target.appointment.professionalId : target.professionalId,
    ready: Boolean(slot && serviceId && (moving || patient)),
    pending,
    patient: { set: setPatient },
    submit,
  };
}
