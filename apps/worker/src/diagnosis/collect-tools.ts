import { ToolOutcome, type Tx } from '@app/db';
import { overPeriods, type Range } from './periods.ts';
import type { Compared, Rate } from './rates.ts';
import { CALENDAR_CODES, CALENDAR_TOOLS } from './thresholds.ts';
import type { Metrics } from './types.ts';

// H-175: the failure rate of each tool, and the calendar's own rate, from tool_calls.

interface ToolRow {
  tool: string;
  outcome: ToolOutcome;
  errorCode: string | null;
  n: number;
}

async function toolRows(tx: Tx, range: Range): Promise<ToolRow[]> {
  const rows = await tx.toolCall.groupBy({
    by: ['tool', 'outcome', 'errorCode'],
    where: { createdAt: range },
    _count: { _all: true },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, n: _count._all }));
}

const sum = (rows: ToolRow[]): number => rows.reduce((total, row) => total + row.n, 0);
const ofTool = (rows: ToolRow[], tool: string) => rows.filter((row) => row.tool === tool);
const failed = (rows: ToolRow[]) => sum(rows.filter((row) => row.outcome === ToolOutcome.failed));
const rateOfTool = (rows: ToolRow[], tool: string): Rate => ({
  bad: failed(ofTool(rows, tool)),
  total: sum(ofTool(rows, tool)),
});

function calendarRate(rows: ToolRow[]): Rate {
  const own = rows.filter((row) => CALENDAR_TOOLS.includes(row.tool));
  const down = own.filter((row) => row.errorCode && CALENDAR_CODES.includes(row.errorCode));
  return { bad: sum(down), total: sum(own) };
}

export async function toolMetrics(
  tx: Tx,
  now: Date,
): Promise<Pick<Metrics, 'toolFailures' | 'calendar'>> {
  const { window, baseline } = await overPeriods(now, (range) => toolRows(tx, range));
  const names = new Set(window.map((row) => row.tool));
  const toolFailures = new Map<string, Compared>(
    [...names].map((tool) => [
      tool,
      { window: rateOfTool(window, tool), baseline: rateOfTool(baseline, tool) },
    ]),
  );
  return {
    toolFailures,
    calendar: { window: calendarRate(window), baseline: calendarRate(baseline) },
  };
}
