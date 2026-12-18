import type { ReactNode } from 'react';
import { ClipboardList, Clock, Stethoscope } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { confirmRemove } from '@/components/ui/confirm-dialog';
import { formatCents } from '@/lib/money';
import { EmptyArt } from '../screens/empty-art';
import { EmptyState } from '../screens/empty-state';
import { AddCard, CARD_GRID, FULL_ROW, PriceCard } from '../screens/price-card';
import { RiseItem } from '../screens/rise';
import { feedback } from './feedback';
import { DETAIL_KEYS, filledCount } from './service-details';
import { ServiceDetailsCopy } from './service-details-copy';
import { ServiceForm } from './service-form';
import { useArchiveService, useCreateService, useUpdateService, type Service } from './setup-api';
import { ServicesCopy as Copy } from './setup-copy';
import { NEW_ITEM, useEditing } from './use-editing';

type Editing = ReturnType<typeof useEditing>;

/** Spec 10, "Serviços e preços": one card per service, edited in place; adding is the last card. */
export function ServiceList({
  services,
  pricesForbidden,
  footer,
}: Readonly<{ services: Service[]; pricesForbidden: boolean; footer?: ReactNode }>) {
  const edit = useEditing();
  return (
    <div className="grid gap-4">
      {pricesForbidden && (
        <p className="rounded-xl bg-attention-soft px-4 py-3 text-sm">{Copy.pricesForbidden}</p>
      )}
      <ServiceCards services={services} edit={edit} />
      {/* Hidden while a form is open, so "Pacotes" is not read as the next step before "Salvar". */}
      {edit.editing === null && footer}
    </div>
  );
}

function ServiceCards({ services, edit }: Readonly<{ services: Service[]; edit: Editing }>) {
  const adding = edit.editing === NEW_ITEM;
  const add = () => {
    edit.open(NEW_ITEM);
  };
  if (services.length === 0 && !adding) {
    return (
      <EmptyState
        art={EmptyArt.services}
        title={Copy.emptyTitle}
        body={Copy.empty}
        action={
          <Button size="lg" onClick={add}>
            {Copy.add}
          </Button>
        }
      />
    );
  }
  return (
    <ul className={CARD_GRID}>
      <AnimatePresence initial={false}>
        {services.map((service, index) => (
          <ServiceItem key={service.id} service={service} index={index} edit={edit} />
        ))}
        <RiseItem key={NEW_ITEM} index={services.length} className={adding ? FULL_ROW : ''}>
          {adding ? <NewService edit={edit} /> : <AddCard label={Copy.add} onClick={add} />}
        </RiseItem>
      </AnimatePresence>
    </ul>
  );
}

function NewService({ edit }: Readonly<{ edit: Editing }>) {
  const create = useCreateService();
  return (
    <ServiceForm
      pending={create.isPending}
      onCancel={edit.close}
      onSubmit={(body) => {
        create.mutate(body, edit.done);
      }}
    />
  );
}

interface ItemProps {
  service: Service;
  index: number;
  edit: Editing;
}

function ServiceItem({ service, index, edit }: Readonly<ItemProps>) {
  const update = useUpdateService();
  const archive = useArchiveService();
  const open = edit.editing === service.id;
  return (
    <RiseItem index={index} className={open ? FULL_ROW : ''}>
      {open ? (
        <ServiceForm
          initial={service}
          pending={update.isPending}
          onCancel={edit.close}
          onRemove={() => {
            confirmRemove(Copy.removeConfirm(service.name), archive.mutate, service.id, feedback);
          }}
          onSubmit={(body) => {
            update.mutate({ id: service.id, body }, edit.done);
          }}
        />
      ) : (
        <PriceCard
          icon={Stethoscope}
          title={service.name}
          price={formatCents(service.priceCents)}
          chips={chipsOf(service)}
          note={service.visibleToPatient ? undefined : Copy.hidden}
          quiet={!service.visibleToPatient}
          editLabel={Copy.editLabel(service.name)}
          onEdit={() => {
            edit.open(service.id);
          }}
        />
      )}
    </RiseItem>
  );
}

/** Duration and how many of the four details are filled (H-80). */
const chipsOf = (service: Service) => [
  { icon: Clock, label: Copy.minutes(service.durationMinutes) },
  {
    icon: ClipboardList,
    label: ServiceDetailsCopy.detailsCount(filledCount(service), DETAIL_KEYS.length),
  },
];
