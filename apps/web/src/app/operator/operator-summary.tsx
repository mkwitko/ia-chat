import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { summarize } from './summary-model';

/** Operational totals above the table: what needs a look first. */
export function OperatorSummary({ rows }: Readonly<{ rows: ClientRow[] }>) {
  const total = summarize(rows);
  const tiles = [
    [Copy.summary.clients, String(total.clients)],
    [Copy.summary.active, String(total.active)],
    [Copy.summary.disconnected, String(total.disconnected)],
    [Copy.summary.human, String(total.humanConversations)],
    [Copy.summary.failed, String(total.failed24h)],
    [Copy.summary.cost, Copy.money(total.costCents)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-6">
      {tiles.map(([label, value]) => (
        <div key={label} className="rounded-xl bg-card p-4 shadow-card">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
