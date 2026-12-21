import { OpenClientPanel } from './open-panel';
import { CopyEmail } from './copy-email';
import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { planUntil } from './plan-label';
import { ReviewToggle } from './review-toggle';

const facts = (c: ClientRow): [string, string][] => [
  [Copy.fact.channel, Copy.channel(c.channelStatus)],
  [Copy.fact.conversations, String(c.conversations7d)],
  [
    Copy.fact.human,
    `${Copy.humanLine(c.humanTotal, c.conversationsTotal)}, ${Copy.humanReasons(c.humanOwnerEcho, c.humanHandoff)}`,
  ],
  [Copy.fact.handoffs, String(c.handoffs7d)],
  [Copy.fact.diagnosis, Copy.diagnosis(c.diagnosisFindings)],
  [Copy.fact.calendar, Copy.calendar(c.calendarConnected)],
  [Copy.fact.payment, Copy.payment(c.paymentAccount)],
  [Copy.fact.setup, Copy.setup(c.setupIssues)],
  [Copy.fact.failed, String(c.failedTurns24h)],
  [Copy.fact.cost, Copy.money(c.costCents)],
];

/** The chosen client: who, how to reach them, the same operational numbers as the table, and the way in. */
export function ClientHeader({ client }: Readonly<{ client: ClientRow }>) {
  const others = client.members.filter((m) => m.email !== client.ownerEmail);
  return (
    <header className="grid gap-2 rounded-xl bg-card p-4 shadow-card">
      <p className="text-xs text-muted-foreground">{Copy.selected}</p>
      <h2 className="text-xl">{client.name}</h2>
      <p className="text-sm text-muted-foreground">
        {client.status} · {client.plan} {planUntil(client.planEndsAt)}
      </p>
      <CopyEmail email={client.ownerEmail} />
      {others.length > 0 && (
        <ul className="grid gap-0.5">
          {others.map((m) => (
            <li key={m.email}>
              <CopyEmail email={m.email} />
            </li>
          ))}
        </ul>
      )}
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {facts(client).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <OpenClientPanel tenantId={client.id} name={client.name} size="default" />
        <ReviewToggle row={client} />
      </div>
    </header>
  );
}
