import type { LucideIcon } from 'lucide-react';
import { ChevronRight, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Cards fill the width: one per row on a phone, two on a tablet, three on a wide screen. */
export const CARD_GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3';
/** An open form spans the whole row of the grid. */
export const FULL_ROW = 'sm:col-span-2 xl:col-span-3';

const TILE = 'grid size-12 shrink-0 place-items-center rounded-2xl';

interface PriceCardProps {
  icon: LucideIcon;
  title: string;
  /** Already formatted ("R$ 180,00"). */
  price: string;
  /** Small chips under the price: duration, sessions. */
  chips: readonly { icon: LucideIcon; label: string }[];
  /** One quiet line under the chips ("R$ 200,00 por sessão", "Só para você"). */
  note?: string | undefined;
  /** Grey tile: the item is kept out of what the assistant says. */
  quiet?: boolean;
  editLabel: string;
  onEdit: () => void;
}

/** A service or a package: icon tile, name, the price in large type, its details as chips. */
export function PriceCard(props: Readonly<PriceCardProps>) {
  const { icon: Icon, title, price, chips, note, quiet = false, editLabel, onEdit } = props;
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={editLabel}
      className="group grid h-full w-full gap-5 rounded-2xl bg-card p-5 text-left shadow-card transition-transform hover:-translate-y-0.5 motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="flex items-start gap-4">
        <span
          className={cn(
            TILE,
            quiet ? 'bg-muted text-muted-foreground' : 'bg-jade-soft text-jade-ink',
          )}
        >
          <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 pt-3 text-base font-semibold text-pretty">{title}</span>
        <ChevronRight
          aria-hidden="true"
          className="mt-3 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        />
      </span>
      <span className="grid gap-2">
        <span className="text-2xl font-semibold tabular-nums">{price}</span>
        <span className="flex flex-wrap gap-2">
          {chips.map(({ icon: ChipIcon, label }) => (
            <Chip key={label} icon={ChipIcon}>
              {label}
            </Chip>
          ))}
        </span>
        {note && <span className="text-sm text-muted-foreground">{note}</span>}
      </span>
    </button>
  );
}

function Chip({ icon: Icon, children }: Readonly<{ icon: LucideIcon; children: ReactNode }>) {
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-medium tabular-nums">
      <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
      {children}
    </span>
  );
}

/** The last card of the grid: the one way to add another. */
export function AddCard({ label, onClick }: Readonly<{ label: string; onClick: () => void }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid min-h-40 h-full w-full place-items-center content-center gap-3 rounded-2xl border-2 border-dashed border-line-strong p-5 font-semibold text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={cn(TILE, 'bg-muted')}>
        <Plus className="size-6" aria-hidden="true" />
      </span>
      {label}
    </button>
  );
}
