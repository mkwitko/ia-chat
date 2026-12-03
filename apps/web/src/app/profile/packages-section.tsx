import { Layers, Package } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { confirmRemove } from '@/components/ui/confirm-dialog';
import { formatCents } from '@/lib/money';
import { EmptyArt } from '../screens/empty-art';
import { EmptyState } from '../screens/empty-state';
import { AddCard, CARD_GRID, FULL_ROW, PriceCard } from '../screens/price-card';
import { RiseItem } from '../screens/rise';
import { feedback } from '../setup/feedback';
import { PackageForm } from './package-form';
import { useProfilePatch, type BusinessPackage } from './profile-api';
import { ProfileCopy as Copy } from './profile-copy';

const NEW = -1;
const CLOSED = null;

/** M-04: packages with an exact price the assistant quotes ("4 sessões", R$ 800,00), as cards. */
export function PackagesSection() {
  const { profile, patch, pending } = useProfilePatch();
  const [open, setOpen] = useState<number | null>(CLOSED);
  if (!profile.data) return null;
  const packages = profile.data.profile.packages;
  const close = () => {
    setOpen(CLOSED);
  };
  // The patch updates the cache at once, so the card shows the new values while it saves.
  const save = (next: BusinessPackage[]) => {
    patch({ packages: next }, feedback);
    close();
  };
  const add = () => {
    setOpen(NEW);
  };
  if (packages.length === 0 && open === CLOSED) return <NoPackages onAdd={add} />;
  const card = { packages, open, setOpen, add, close, save, pending };
  return (
    <ul className={CARD_GRID}>
      <AnimatePresence initial={false}>
        {packages.map((item, index) => (
          <RiseItem
            key={`${item.name}-${String(index)}`}
            index={index}
            className={open === index ? FULL_ROW : ''}
          >
            <PackageSlot {...card} index={index} />
          </RiseItem>
        ))}
        <RiseItem key="new" index={packages.length} className={open === NEW ? FULL_ROW : ''}>
          <PackageSlot {...card} index={NEW} />
        </RiseItem>
      </AnimatePresence>
    </ul>
  );
}

interface SlotProps {
  packages: BusinessPackage[];
  index: number;
  open: number | null;
  setOpen: (index: number) => void;
  add: () => void;
  close: () => void;
  save: (next: BusinessPackage[]) => void;
  pending: boolean;
}

/** One place in the grid: the card, its editor when open, or the "add" card at the end. */
function PackageSlot({
  packages,
  index,
  open,
  setOpen,
  add,
  close,
  save,
  pending,
}: Readonly<SlotProps>) {
  const item = packages[index];
  const others = packages.filter((_, at) => at !== index);
  if (open === index)
    return (
      <PackageForm
        initial={item}
        pending={pending}
        onCancel={close}
        onSave={(next) => {
          save(item ? packages.map((old, at) => (at === index ? next : old)) : [...packages, next]);
        }}
        onRemove={
          item &&
          (() => {
            confirmRemove(Copy.removePackageConfirm(item.name), save, others);
          })
        }
      />
    );
  if (!item) return <AddCard label={Copy.addPackage} onClick={add} />;
  return (
    <PackageCard
      item={item}
      onEdit={() => {
        setOpen(index);
      }}
    />
  );
}

function PackageCard({ item, onEdit }: Readonly<{ item: BusinessPackage; onEdit: () => void }>) {
  const each = item.sessions ? Math.round(item.priceCents / item.sessions) : null;
  return (
    <PriceCard
      icon={Package}
      title={item.name}
      price={formatCents(item.priceCents)}
      chips={
        item.sessions ? [{ icon: Layers, label: Copy.packageSessionsCount(item.sessions) }] : []
      }
      note={each === null ? undefined : Copy.perSession(formatCents(each))}
      editLabel={Copy.editPackageLabel(item.name)}
      onEdit={onEdit}
    />
  );
}

function NoPackages({ onAdd }: Readonly<{ onAdd: () => void }>) {
  return (
    <EmptyState
      art={EmptyArt.packages}
      title={Copy.packagesEmptyTitle}
      body={Copy.noPackages}
      action={
        <Button size="lg" onClick={onAdd}>
          {Copy.addPackage}
        </Button>
      }
    />
  );
}
