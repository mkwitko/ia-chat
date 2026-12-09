import { useState } from 'react';
import { Navigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Route } from '@/routes';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { NO_FILTERS, useLogs, type LogEntry, type LogFilters } from './logs-api';
import { LogsCopy as Copy } from './logs-copy';
import { LogFiltersBar } from './logs-filters';
import { useClients } from './operator-api';

const FIRST_PAGE = 1;

/** H-168: the operator's records on their own screen, filtered and paginated. */
export function LogsScreen() {
  const clients = useClients();
  const [filters, setFilters] = useState<LogFilters>(NO_FILTERS);
  const [page, setPage] = useState(FIRST_PAGE);
  const logs = useLogs(filters, page);
  if (clients.isError) return <Navigate to={Route.more} replace />;
  return (
    <Screen back={{ to: Route.operator, label: Copy.back }} title={Copy.title}>
      <div className="grid gap-4 px-4 pb-10 md:px-0">
        <p className="text-sm text-muted-foreground">{Copy.intro}</p>
        <LogFiltersBar
          clients={clients.data ?? []}
          value={filters}
          onChange={(next) => {
            setFilters(next);
            setPage(FIRST_PAGE);
          }}
        />
        <LogList logs={logs} />
        {logs.data && <Pager page={page} hasMore={logs.data.hasMore} onPage={setPage} />}
      </div>
    </Screen>
  );
}

function Entry({ entry }: Readonly<{ entry: LogEntry }>) {
  const details = Copy.details(entry);
  return (
    <li className="grid gap-0.5 border-b pb-2 last:border-0 last:pb-0">
      <span className="font-medium">{Copy.typeLabel(entry.type)}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{Copy.meta(entry)}</span>
      {details && <span className="break-words text-sm">{details}</span>}
    </li>
  );
}

interface PagerProps {
  page: number;
  hasMore: boolean;
  onPage: (page: number) => void;
}

function Pager({ page, hasMore, onPage }: Readonly<PagerProps>) {
  if (page === FIRST_PAGE && !hasMore) return null;
  return (
    <nav aria-label={Copy.pager.page(page)} className="flex items-center justify-between gap-3">
      <Button
        variant="outline"
        disabled={page === FIRST_PAGE}
        onClick={() => {
          onPage(page - 1);
        }}
      >
        {Copy.pager.previous}
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">{Copy.pager.page(page)}</span>
      <Button
        variant="outline"
        disabled={!hasMore}
        onClick={() => {
          onPage(page + 1);
        }}
      >
        {Copy.pager.next}
      </Button>
    </nav>
  );
}

function LogList({ logs }: Readonly<{ logs: ReturnType<typeof useLogs> }>) {
  if (logs.isPending) return <ListSkeleton />;
  if (logs.isError) {
    return (
      <LoadError
        message={Copy.failed}
        onRetry={() => {
          void logs.refetch();
        }}
      />
    );
  }
  if (logs.data.items.length === 0) {
    return <p className="rounded-2xl bg-card p-6 text-center text-sm shadow-card">{Copy.empty}</p>;
  }
  return (
    <ul className="grid gap-2 rounded-2xl bg-card p-4 shadow-card md:p-5">
      {logs.data.items.map((entry) => (
        <Entry key={entry.id} entry={entry} />
      ))}
    </ul>
  );
}
