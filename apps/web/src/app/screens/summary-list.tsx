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

const ROW =
  'group flex h-full min-h-24 items-center gap-4 px-4 py-3 transition-colors hover:bg-muted active:bg-muted focus-visible:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:px-5';

/**
 * The settings summary pattern (owner, 26/11/2026; cards since 01/12/2026): one card per topic with
 * its value in plain words and a status. The first topic still to set up carries the page's one filled button.
 */
export function SummaryList({ items }: Readonly<{ items: readonly SummaryItem[] }>) {
  const shown = items.filter((item) => item.summary !== null);
  const next = shown.find((item) => item.summary?.status === TopicStatus.todo);
  return (
    <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
      {shown.map((item) => (
        <li key={item.to} className="panel">
          <SummaryRow item={item} next={item === next} showDone={next !== undefined} />
        </li>
      ))}
    </ul>
  );
}

function SummaryRow({
  item,
  next,
  showDone,
}: Readonly<{ item: SummaryItem; next: boolean; showDone: boolean }>) {
  const Icon = item.icon;
  return (
    <Link to={item.to} className={ROW}>
      <Icon
        className="size-5 shrink-0 text-muted-foreground"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="text-base font-medium">{item.label}</span>
        <Value summary={item.summary} showDone={showDone} />
      </span>
      <Action next={next} verb={verbOf(item)} loading={item.summary === undefined} />
    </Link>
  );
}

function Value({
  summary,
  showDone,
}: Readonly<{ summary: TopicSummary | undefined | null; showDone: boolean }>) {
  if (!summary) return <span className="h-4 w-40 animate-pulse rounded bg-muted" />;
  return (
    <>
      <span className="line-clamp-2 text-sm text-muted-foreground">{summary.value}</span>
      {summary.status && (showDone || summary.status !== TopicStatus.done) && (
        <StatusBadge status={summary.status} />
      )}
    </>
  );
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
    return <span className="h-4 w-14 shrink-0 animate-pulse rounded bg-muted" aria-hidden="true" />;
  if (next)
    return (
      <span className="shrink-0 rounded-lg bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground">
        {StatusCopy.setUp}
      </span>
    );
  return (
    <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-muted-foreground group-hover:text-foreground group-focus-visible:text-foreground">
      {verb}
      <ChevronRight className="size-4" aria-hidden="true" />
    </span>
  );
}
