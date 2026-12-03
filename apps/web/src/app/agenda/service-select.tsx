import { useEffect } from 'react';
import { Link } from 'react-router';
import { Label } from '@/components/ui/label';
import { LoadingFrame, Skeleton } from '@/components/ui/skeleton';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { useServices, type Service } from '../setup/setup-api';
import { LoadError } from '../inbox/query-states';
import { AvailabilityCopy, BookingCopy as Copy } from './agenda-copy';

interface SelectProps {
  value: string;
  onChange: (id: string) => void;
}

/** Up to six services are cards to tap; more fall back to the phone's own picker. */
const MAX_CARDS = 6;
const SKELETON_CARDS = 2;

/** Skeleton while loading; "no services" only once loaded; a single service is picked for you. */
export function ServiceSelect({ value, onChange }: Readonly<SelectProps>) {
  const query = useServices();
  const services = query.data?.services;
  const only = services?.length === 1 ? services[0] : undefined;
  useEffect(() => {
    if (only && !value) onChange(only.id);
  }, [only, value, onChange]);
  if (query.isError)
    return <LoadError message={AvailabilityCopy.loadFailed} onRetry={() => void query.refetch()} />;
  if (!services) return <ServicesSkeleton />;
  if (services.length === 0) return <NoServices />;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-semibold">{Copy.service}</legend>
      {services.length > MAX_CARDS ? (
        <ServiceDropdown services={services} value={value} onChange={onChange} />
      ) : (
        <ServiceCards services={services} value={value} onChange={onChange} />
      )}
    </fieldset>
  );
}

type ListProps = SelectProps & { services: Service[] };

function ServiceCards({ services, value, onChange }: Readonly<ListProps>) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
              {Copy.minutes(service.durationMinutes)} · {formatCents(service.priceCents)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function ServiceDropdown({ services, value, onChange }: Readonly<ListProps>) {
  return (
    <>
      <Label htmlFor="booking-service" className="sr-only">
        {Copy.service}
      </Label>
      <select
        id="booking-service"
        className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
        value={value}
        required
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value="">{Copy.servicePlaceholder}</option>
        {services.map((service) => (
          <option key={service.id} value={service.id}>
            {service.name} · {Copy.minutes(service.durationMinutes)} ·{' '}
            {formatCents(service.priceCents)}
          </option>
        ))}
      </select>
    </>
  );
}

function NoServices() {
  return (
    <div className="grid justify-items-start gap-2 rounded-xl bg-muted/50 px-4 py-4">
      <p className="text-sm">{Copy.noServices}</p>
      <Link to={Route.clinicServices} className="text-sm font-medium underline underline-offset-4">
        {Copy.addService}
      </Link>
    </div>
  );
}

function ServicesSkeleton() {
  return (
    <LoadingFrame className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <Skeleton key={index} className="h-16 rounded-xl" />
      ))}
    </LoadingFrame>
  );
}
