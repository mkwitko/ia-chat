import * as m from 'motion/react-m';
import { SPRING } from '@/lib/motion';
import { Check, ChevronRight, CircleAlert, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { StatusCopy } from '../clinic/clinic-copy';
import { TopicStatus, type TopicSummary } from '../clinic/clinic-model';

/** One topic of a settings summary; `summary` is undefined while it loads, null to hide the row. */
export interface SummaryItem {
  label: string;
  to: string;
  icon: LucideIcon;
  summary: TopicSummary | null | undefined;
  /**
   * One rule on every summary: a row that opens an editor says "Editar" (or "Configurar" while
   * missing); a row that only leads to a page to read or act on names that ("Abrir", "Testar").
   */
  verb?: string;
}

const CARD =
  'group flex h-full flex-col gap-5 p-5 transition-colors hover:bg-muted/60 active:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:p-6';

/** The icon tile: jade when settled, amber while the topic still waits for setup. */
const TILE = {
  calm: 'bg-jade-soft text-jade-ink',
  todo: 'bg-attention-soft text-attention',
} as const;

/**
 * The settings summary pattern (owner, 26/11/2026; cards since 01/12/2026): one card per topic with
 * its value in plain words and a status. The first topic still to set up carries the page's one
 * filled button.
 */
const STAGGER_S = 0.04;

export function SummaryList({ items }: Readonly<{ items: readonly SummaryItem[] }>) {
  const shown = items.filter((item) => item.summary !== null);
  const next = shown.find((item) => item.summary?.status === TopicStatus.todo);
  return (
    <ul className="grid gap-4 md:grid-cols-2 md:gap-5 2xl:grid-cols-3">
      {shown.map((item, index) => (
        <m.li
          key={item.to}
          className="panel"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          // The cards settle one after another, a beat apart.
          transition={{ ...SPRING, delay: index * STAGGER_S }}
        >
          <SummaryCard item={item} next={item === next} showDone={next !== undefined} />
        </m.li>
      ))}
    </ul>
  );
}

function SummaryCard({
  item,
  next,
  showDone,
}: Readonly<{ item: SummaryItem; next: boolean; showDone: boolean }>) {
  const Icon = item.icon;
  const status = item.summary?.status;
  const tile = status === TopicStatus.todo ? TILE.todo : TILE.calm;
  return (
    <Link to={item.to} className={CARD}>
      <span className="flex items-start justify-between gap-3">
        <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${tile}`}>
          <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        {status && (showDone || status !== TopicStatus.done) && <StatusBadge status={status} />}
      </span>
      <span className="grid flex-1 content-start gap-1.5">
        <span className="text-lg font-medium">{item.label}</span>
        <Value summary={item.summary} />
      </span>
      <Action next={next} verb={verbOf(item)} loading={item.summary === undefined} />
    </Link>
  );
}

function Value({ summary }: Readonly<{ summary: TopicSummary | undefined | null }>) {
  if (!summary) return <span className="h-4 w-40 animate-pulse rounded bg-muted" />;
  return <span className="line-clamp-3 text-sm text-muted-foreground">{summary.value}</span>;
}

export function StatusBadge({ status }: Readonly<{ status: TopicStatus }>) {
  switch (status) {
    case TopicStatus.done:
      return (
        <span className="flex items-center gap-1 text-sm font-medium text-ok">
          <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          {StatusCopy.done}
        </span>
      );
    case TopicStatus.todo:
      return (
        <span className="flex items-center gap-1 text-sm font-medium text-attention">
          <CircleAlert className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
          {StatusCopy.todo}
        </span>
      );
    case TopicStatus.optional:
      return (
        <span className="text-sm font-medium text-muted-foreground">{StatusCopy.optional}</span>
      );
    default: {
      const never: never = status;
      return never;
    }
  }
}

/** "Configurar" when missing; otherwise the row's own verb, or "Editar" for an editor. */
function verbOf(item: SummaryItem): string {
  if (item.summary?.status === TopicStatus.todo) return StatusCopy.setUp;
  return item.verb ?? StatusCopy.edit;
}

interface ActionProps {
  next: boolean;
  verb: string;
  /** The row's summary has not arrived: a placeholder, not a verb that changes on arrival. */
  loading: boolean;
}

/** The verb on every row; the next topic to set up gets the filled "Configurar". */
function Action({ next, verb, loading }: Readonly<ActionProps>) {
  if (loading)
    return <span className="h-4 w-14 animate-pulse rounded bg-muted" aria-hidden="true" />;
  if (next)
    return (
      <span className="self-start rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground">
        {StatusCopy.setUp}
      </span>
    );
  return (
    <span className="flex items-center gap-0.5 self-start text-sm font-medium text-muted-foreground group-hover:text-foreground group-focus-visible:text-foreground">
      {verb}
      <ChevronRight className="size-4" aria-hidden="true" />
    </span>
  );
}
