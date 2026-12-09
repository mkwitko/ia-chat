import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { formatPhone } from '@/lib/phone';
import { customerPath } from '@/routes';
import type { InsightAnswer, InsightRow } from './insights-api';
import { GroupHeading, InsightCopy as Copy, rowLabel } from './insights-copy';

// JOR-06 (H-133): one answer, worded by code from the API's counts. A share only when the API
// sent one (enough cases); names only when the API sent them (`customers: read`).

/** Rows split by their group, in the order the API sent them. */
function groupsOf(rows: InsightRow[]): [string, InsightRow[]][] {
  const groups = new Map<string, InsightRow[]>();
  for (const row of rows) {
    const key = GroupHeading[row.group] ? row.group : '';
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups];
}

/** Some line has a base but too few cases for a share. */
const fewData = (rows: InsightRow[]) =>
  rows.some((row) => row.of !== null && row.of > 0 && row.percent === null);

export function AnswerView({ answer }: Readonly<{ answer: InsightAnswer }>) {
  return (
    <div className="grid gap-4">
      <p className="text-lg font-medium text-pretty">
        {Copy.headline[answer.queryId](answer.total)}
      </p>
      {Copy.rowsNote[answer.queryId] && (
        <p className="text-sm text-muted-foreground">{Copy.rowsNote[answer.queryId]}</p>
      )}
      {groupsOf(answer.rows).map(([group, rows]) => (
        <div key={group} className="grid gap-1">
          {group && <p className="text-sm text-muted-foreground">{GroupHeading[group]}</p>}
          <ul className="grid divide-y">
            {rows.map((row) => (
              <li
                key={`${row.group}-${row.key}`}
                className="flex min-h-11 items-center justify-between gap-3 py-2"
              >
                <span className="text-pretty">{rowLabel(answer.queryId, row)}</span>
                <span className="shrink-0 font-semibold tabular-nums">{Copy.share(row)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {fewData(answer.rows) && <p className="text-sm text-muted-foreground">{Copy.fewData}</p>}
      {answer.people && answer.people.length > 0 && <People people={answer.people} />}
    </div>
  );
}

function People({ people }: Readonly<{ people: NonNullable<InsightAnswer['people']> }>) {
  return (
    <div className="grid gap-1">
      <p className="text-sm text-muted-foreground">{Copy.people}</p>
      <ul className="grid divide-y">
        {people.map(({ contactId, name }) => (
          <li key={contactId}>
            <Link
              to={customerPath(contactId)}
              className="flex min-h-11 items-center justify-between gap-3 py-2"
            >
              <span className="font-medium">{name ? formatPhone(name) : Copy.noName}</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
