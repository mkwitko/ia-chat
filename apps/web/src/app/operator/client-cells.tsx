import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { minutesSince } from './operator-time';

const TD = 'px-3 py-2 align-top';

const ageOf = (iso: string | null) => {
  const minutes = minutesSince(iso, new Date());
  return minutes === null ? Copy.never : Copy.ago(minutes);
};

/** WhatsApp state and when the patients last wrote. */
export function ChannelCell({ row }: Readonly<{ row: ClientRow }>) {
  return (
    <td className={TD}>
      {Copy.channel(row.channelStatus)}
      <span className="block text-xs text-muted-foreground">
        {Copy.lastInbound(ageOf(row.lastInboundAt))}
      </span>
    </td>
  );
}

/** Conversations now with a person, and why (owner on the phone vs the assistant handing over). */
export function HumanCell({ row }: Readonly<{ row: ClientRow }>) {
  return (
    <td className={TD}>
      {Copy.humanLine(row.humanTotal, row.conversationsTotal)}
      <span className="block text-xs text-muted-foreground">
        {Copy.humanReasons(row.humanOwnerEcho, row.humanHandoff)}
      </span>
    </td>
  );
}

/** The plain facts of the other columns, in table order. */
export function FactCells({ row }: Readonly<{ row: ClientRow }>) {
  return (
    <>
      <td className={TD}>{row.conversations7d}</td>
      <HumanCell row={row} />
      <td className={TD}>{row.handoffs7d}</td>
      <td className={row.diagnosisFindings > 0 ? `${TD} text-destructive` : TD}>
        {Copy.diagnosis(row.diagnosisFindings)}
      </td>
      <td className={TD}>{Copy.calendar(row.calendarConnected)}</td>
      <td className={TD}>{Copy.payment(row.paymentAccount)}</td>
      <td className={TD}>{Copy.setup(row.setupIssues)}</td>
      <td className={TD}>{ageOf(row.lastActivityAt)}</td>
      <td className={TD}>{Copy.money(row.costCents)}</td>
    </>
  );
}
