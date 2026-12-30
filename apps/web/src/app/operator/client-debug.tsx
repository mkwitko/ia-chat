import { ClientScores } from './client-scores';
import { useTenantConversations, type TenantConversations } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/** Per-conversation debug data of the chosen client: ids and numbers only, never message text. */
export function ClientDebug({ tenantId, name }: Readonly<{ tenantId: string; name: string }>) {
  const detail = useTenantConversations(tenantId);
  if (!detail.data) return null;
  return (
    <>
      <ClientScores tenantId={tenantId} name={name} scores={detail.data.scores} />
      <section className="grid gap-4 rounded-xl bg-card p-4 text-sm tabular-nums shadow-card">
        <h2 className="text-lg">{Copy.detail.heading}</h2>
        <Lists data={detail.data} />
      </section>
    </>
  );
}

function Lists({ data }: Readonly<{ data: TenantConversations }>) {
  const d = Copy.detail;
  return (
    <>
      <List
        title={d.review}
        lines={data.review.days.map((x) => d.reviewDay(x.reviewDay, x.passed, x.reviewed))}
      />
      <List
        title={d.reviewFailed}
        lines={data.review.failed.map((f) => d.reviewFailLine(f.conversationId, f.failures))}
      />
      <List
        title={d.costs}
        lines={data.costs.map((c) => d.costLine(c.conversationId, c.costCents))}
      />
      <List
        title={d.issues}
        lines={data.issues.map((i) => d.issueLine(i.conversationId, i.state, i.turns))}
      />
      <List
        title={d.handoffs}
        lines={data.handoffs.map((h) => d.handoffLine(h.conversationId, h.reason))}
      />
    </>
  );
}

function List({ title, lines }: Readonly<{ title: string; lines: string[] }>) {
  return (
    <div className="grid gap-1">
      <h3 className="font-semibold">{title}</h3>
      {lines.length === 0 ? (
        <p className="text-muted-foreground">{Copy.detail.none}</p>
      ) : (
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
