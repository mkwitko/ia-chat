import { TriangleAlert } from 'lucide-react';
import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { planDaysLeft, planEndsSoon } from './operator-time';
import { formatDate } from './plan-label';

/** H-169: plans released by hand that end within 7 days; nothing renders when there are none. */
export function PlanNotices({ rows }: Readonly<{ rows: ClientRow[] }>) {
  const now = new Date();
  const ending = rows.flatMap((row) => {
    const days = planDaysLeft(row.planEndsAt, now);
    return row.planEndsAt && planEndsSoon(row.planEndsAt, now) && days !== null
      ? [{ row, endsAt: row.planEndsAt, days }]
      : [];
  });
  if (ending.length === 0) return null;
  return (
    <section
      aria-label={Copy.notices.heading}
      className="grid gap-2 rounded-2xl bg-card p-5 shadow-card md:p-6"
    >
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <TriangleAlert className="size-5 text-danger" aria-hidden="true" />
        {Copy.notices.heading}
      </h2>
      <p className="text-sm text-muted-foreground">{Copy.notices.hint}</p>
      <ul className="grid gap-1 text-sm">
        {ending.map(({ row, endsAt, days }) => (
          <li key={row.id}>{Copy.notices.line(row.name, formatDate(endsAt), days)}</li>
        ))}
      </ul>
    </section>
  );
}
