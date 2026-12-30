import { FormActions } from '../setup/fields';
import { BookingCopy as Copy } from './agenda-copy';
import { dayOf, dayTitle, timeLabel } from './agenda-dates';
import { firstDayWithSlots, nextDayWithSlots, stripDays } from './booking-model';
import { DayStrip, useDayCounts } from './day-strip';
import { PatientPicker } from './patient-picker';
import { ServiceSelect } from './service-select';
import { SlotPicker, SlotsSkeleton } from './slot-picker';
import { useBookingForm, type BookingTarget } from './use-booking-form';

export { BookingKind, type BookingTarget } from './use-booking-form';

interface FormProps {
  target: BookingTarget;
  timezone: string;
  onClose: () => void;
}

type Form = ReturnType<typeof useBookingForm>;

/**
 * RF-48: the same rules and the same constraint as the assistant; a taken slot says so kindly.
 * One column, top to bottom: Paciente → Serviço → Dia → Horário → summary and "Marcar".
 */
export function BookingForm({ target, timezone, onClose }: Readonly<FormProps>) {
  const form = useBookingForm({ target, onClose });
  const slot = form.slot.value;
  return (
    <form
      className="mx-4 mb-4 grid gap-6 rounded-xl bg-card p-4 shadow-card md:mx-0 md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      <h2 className="text-lg">{form.moving ? Copy.titleMove : Copy.titleNew}</h2>
      {!form.moving && <PatientPicker onChange={form.patient.set} />}
      {!form.moving && <ServiceSelect value={form.service.id} onChange={form.service.set} />}
      {form.service.id ? (
        <WhenFields form={form} timezone={timezone} clicked={target.day} />
      ) : (
        <p className="text-sm text-muted-foreground">{Copy.pickService}</p>
      )}
      {slot && (
        <p className="text-base font-semibold first-letter:uppercase" aria-live="polite">
          {Copy.summary(
            dayTitle(dayOf(slot.startsAt, timezone)),
            timeLabel(slot.startsAt, timezone),
          )}
        </p>
      )}
      <FormActions
        pending={form.pending}
        disabled={!form.ready}
        saveLabel={form.moving ? Copy.submitMove : Copy.submit}
        onCancel={onClose}
        cancelLabel={Copy.close}
      />
    </form>
  );
}

interface WhenProps {
  form: Form;
  timezone: string;
  /** The day the Agenda was on (or the grid cell tapped). */
  clicked: string;
}

/** Day strip with the free slots per day, then the chosen day's slots. */
function WhenFields({ form, timezone, clicked }: Readonly<WhenProps>) {
  const days = stripDays(dayOf(new Date().toISOString(), timezone), clicked);
  const { professionalId, movingId: moving } = form;
  const counts = useDayCounts(days, { serviceId: form.service.id, professionalId, moving });
  const day = form.day.value ?? firstDayWithSlots(days, counts, clicked);
  const loaded = [...counts.values()].every((count) => count !== undefined);
  return (
    <>
      <DayStrip days={days} counts={counts} value={day} onPick={form.day.set} />
      <section className="grid gap-3" aria-live="polite">
        <h3 className="text-sm font-semibold">{Copy.slots}</h3>
        {day && (
          <SlotPicker
            day={day}
            serviceId={form.service.id}
            professionalId={professionalId}
            moving={moving}
            timezone={timezone}
            value={form.slot.value}
            onChange={form.slot.set}
            nextDay={nextDayWithSlots(days, counts, day)}
            onDay={form.day.set}
          />
        )}
        {!day && !loaded && <SlotsSkeleton />}
        {!day && loaded && <p className="text-sm text-muted-foreground">{Copy.noDaysAhead}</p>}
      </section>
    </>
  );
}
