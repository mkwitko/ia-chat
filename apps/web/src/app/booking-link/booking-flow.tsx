import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Slot } from '../agenda/agenda-api';
import { PublicBookingCopy as Copy } from './booking-copy';
import {
  SLOT_TAKEN,
  useBookThroughLink,
  type LinkService,
  type LinkView,
} from './booking-link-api';
import { Done, WhatsappButton, whenOf } from './booking-frame';
import { LinkSlots } from './booking-slots';

// H-83: service, day, time, confirm. Deposit services go to WhatsApp (the Pix code is sent
// there); everything else books through the same agenda path as the panel and the assistant.

interface Picked {
  slot: Slot;
  /** One per choice: a double tap on "Marcar" returns the same booking. */
  key: string;
}

export function BookingFlow({ token, view }: Readonly<{ token: string; view: LinkView }>) {
  const only = view.services.length === 1 ? view.services[0] : undefined;
  const [serviceId, setServiceId] = useState(only?.id);
  const book = useBookThroughLink(token);
  const service = view.services.find((one) => one.id === serviceId);
  if (book.data)
    return (
      <Done
        title={Copy.doneTitle}
        booked={book.data.booked}
        timezone={view.timezone}
        whatsapp={view.whatsapp}
      />
    );
  return (
    <div className="grid gap-6">
      <ServiceCards
        services={view.services}
        value={serviceId}
        onChange={(id) => {
          book.reset();
          setServiceId(id);
        }}
      />
      {service?.deposit && <DepositNote whatsapp={view.whatsapp} />}
      {service && !service.deposit && (
        <SlotBooking key={service.id} {...{ token, service, view, book }} />
      )}
    </div>
  );
}

interface SlotBookingProps {
  token: string;
  service: LinkService;
  view: LinkView;
  book: ReturnType<typeof useBookThroughLink>;
}

/** The day's slots, then "Marcar" with the summary. */
function SlotBooking({ token, service, view, book }: Readonly<SlotBookingProps>) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const taken = book.error instanceof ApiError && book.error.code === SLOT_TAKEN;
  return (
    <>
      <LinkSlots
        token={token}
        serviceId={service.id}
        timezone={view.timezone}
        value={picked?.slot ?? null}
        onChange={(slot) => {
          book.reset();
          setPicked({ slot, key: crypto.randomUUID() });
        }}
      />
      {book.isError && (
        <p role="alert" className="text-center text-sm text-destructive">
          {taken ? Copy.taken : Copy.failed}
        </p>
      )}
      {picked && !taken && (
        <Button
          size="lg"
          pending={book.isPending}
          onClick={() => {
            const { startsAt, professionalId } = picked.slot;
            book.mutate({ key: picked.key, serviceId: service.id, startsAt, professionalId });
          }}
        >
          {Copy.confirm} · {whenOf(picked.slot.startsAt, view.timezone)}
        </Button>
      )}
    </>
  );
}

function DepositNote({ whatsapp }: Readonly<{ whatsapp: string | null }>) {
  return (
    <div className="grid gap-3 rounded-xl bg-muted/50 px-4 py-5 text-center">
      <p>{Copy.depositNote}</p>
      {whatsapp && <WhatsappButton phone={whatsapp} />}
    </div>
  );
}

interface CardsProps {
  services: LinkService[];
  value: string | undefined;
  onChange: (id: string) => void;
}

function ServiceCards({ services, value, onChange }: Readonly<CardsProps>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-semibold">{Copy.service}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {services.map((service) => {
          const on = service.id === value;
          return (
            <button
              key={service.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                onChange(service.id);
              }}
              className={cn(
                'grid min-h-16 gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                on
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input bg-card hover:bg-muted',
              )}
            >
              <span className="text-base font-semibold">{service.name}</span>
              <span className={cn('text-sm tabular-nums', !on && 'text-muted-foreground')}>
                {Copy.minutes(service.minutes)}
                {service.priceCents !== null && ` · ${formatCents(service.priceCents)}`}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
