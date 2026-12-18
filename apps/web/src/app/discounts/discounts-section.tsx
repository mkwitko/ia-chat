import { Percent, Stethoscope, Tag } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { confirmRemove } from '@/components/ui/confirm-dialog';
import { formatCents } from '@/lib/money';
import { EmptyArt } from '../screens/empty-art';
import { EmptyState } from '../screens/empty-state';
import { AddCard, CARD_GRID, FULL_ROW, PriceCard } from '../screens/price-card';
import { RiseItem } from '../screens/rise';
import { feedback } from '../setup/feedback';
import { useServices, type Service } from '../setup/setup-api';
import { NEW_ITEM, useEditing } from '../setup/use-editing';
import { DiscountForm } from './discount-form';
import {
  DiscountKind,
  useCreateDiscount,
  useDiscounts,
  useRemoveDiscount,
  useUpdateDiscount,
  type Discount,
} from './discounts-api';
import { FeatureSwitch } from '../features/feature-switch';
import { FeatureKey } from '../features/features-api';
import { DiscountsCopy as Copy } from './discounts-copy';

type Editing = ReturnType<typeof useEditing>;

const titleOf = (item: Discount) =>
  item.kind === DiscountKind.percent
    ? Copy.percentTitle(item.value)
    : Copy.fixedTitle(formatCents(item.value));

/** H-112: one card per discount rule, edited in place; adding is the last card. */
export function DiscountsSection() {
  return (
    <div className="grid gap-5">
      <FeatureSwitch feature={FeatureKey.serviceDiscounts} />
      <DiscountsBody />
    </div>
  );
}

function DiscountsBody() {
  const discounts = useDiscounts();
  const services = useServices().data?.services ?? [];
  const edit = useEditing();
  const items = discounts.data?.discounts;
  if (!items) return null;
  const adding = edit.editing === NEW_ITEM;
  const add = () => {
    edit.open(NEW_ITEM);
  };
  if (items.length === 0 && !adding)
    return (
      <EmptyState
        art={EmptyArt.packages}
        title={Copy.emptyTitle}
        body={Copy.empty}
        action={
          <Button size="lg" onClick={add}>
            {Copy.add}
          </Button>
        }
      />
    );
  return <DiscountGrid items={items} services={services} edit={edit} />;
}

function DiscountGrid({
  items,
  services,
  edit,
}: Readonly<{ items: Discount[]; services: Service[]; edit: Editing }>) {
  const adding = edit.editing === NEW_ITEM;
  return (
    <ul className={CARD_GRID}>
      <AnimatePresence initial={false}>
        {items.map((item, index) => (
          <RiseItem
            key={item.id}
            index={index}
            className={edit.editing === item.id ? FULL_ROW : ''}
          >
            <DiscountSlot item={item} services={services} edit={edit} />
          </RiseItem>
        ))}
        <RiseItem key={NEW_ITEM} index={items.length} className={adding ? FULL_ROW : ''}>
          {adding ? (
            <NewDiscount services={services} edit={edit} />
          ) : (
            <AddCard
              label={Copy.add}
              onClick={() => {
                edit.open(NEW_ITEM);
              }}
            />
          )}
        </RiseItem>
      </AnimatePresence>
    </ul>
  );
}

function NewDiscount({ services, edit }: Readonly<{ services: Service[]; edit: Editing }>) {
  const create = useCreateDiscount();
  return (
    <DiscountForm
      services={services}
      pending={create.isPending}
      onCancel={edit.close}
      onSubmit={(body) => {
        create.mutate(body, edit.done);
      }}
    />
  );
}

interface SlotProps {
  item: Discount;
  services: Service[];
  edit: Editing;
}

function DiscountSlot({ item, services, edit }: Readonly<SlotProps>) {
  const update = useUpdateDiscount();
  const remove = useRemoveDiscount();
  if (edit.editing === item.id)
    return (
      <DiscountForm
        initial={item}
        services={services}
        pending={update.isPending}
        onCancel={edit.close}
        onRemove={() => {
          confirmRemove(Copy.removeConfirm(titleOf(item)), remove.mutate, item.id, feedback);
        }}
        onSubmit={(body) => {
          update.mutate({ id: item.id, body }, edit.done);
        }}
      />
    );
  const service = services.find((candidate) => candidate.id === item.serviceId);
  return (
    <PriceCard
      icon={item.kind === DiscountKind.percent ? Percent : Tag}
      title={titleOf(item)}
      price={item.condition ?? Copy.noCondition}
      chips={[{ icon: Stethoscope, label: service?.name ?? Copy.allServices }]}
      note={item.active ? undefined : Copy.inactive}
      quiet={!item.active}
      editLabel={Copy.editLabel(titleOf(item))}
      onEdit={() => {
        edit.open(item.id);
      }}
    />
  );
}
