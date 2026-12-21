import { useAccessState, useTenantConversations } from './access-api';
import { AccessCopy as Copy } from './access-copy';
import { AccessForm } from './access-form';
import { AccessHistory } from './access-history';
import { ActiveGrant } from './access-status';
import { OpenClientPanel } from './open-panel';
import type { ClientRow, TenantConversations } from './operator-api';

/** RN-35: reason and deadline first; the per-conversation data only loads under an active grant. */
export function AccessPanel({ client }: Readonly<{ client: ClientRow }>) {
  const state = useAccessState(client.id);
  const active = state.data?.active ?? null;
  const detail = useTenantConversations(client.id, active !== null);
  return (
    <section className="grid gap-4 rounded-xl bg-card p-4 shadow-card">
      <h2 className="text-lg">{Copy.heading(client.name)}</h2>
      <p className="text-sm text-muted-foreground">{Copy.intro}</p>
      {state.data &&
        (active ? (
          <>
            <ActiveGrant tenantId={client.id} grant={active} />
            <OpenClientPanel tenantId={client.id} name={client.name} />
          </>
        ) : (
          <>
            <p role="status" className="font-semibold">
              {Copy.none.title}
            </p>
            <p className="text-sm text-muted-foreground">{Copy.none.hint}</p>
            <AccessForm tenantId={client.id} />
          </>
        ))}
      {detail.isError && <p role="status">{Copy.detail.expired}</p>}
      {detail.data && <Detail data={detail.data} />}
      {state.data && <AccessHistory grants={state.data.recent} />}
    </section>
  );
}

function Detail({ data }: Readonly<{ data: TenantConversations }>) {
  return (
    <div className="grid gap-4 text-sm tabular-nums">
      <List
        title={Copy.detail.review}
        lines={data.review.days.map((d) =>
          Copy.detail.reviewDay(d.reviewDay, d.passed, d.reviewed),
        )}
      />
      <List
        title={Copy.detail.reviewFailed}
        lines={data.review.failed.map((f) =>
          Copy.detail.reviewFailLine(f.conversationId, f.failures),
        )}
      />
      <List
        title={Copy.detail.costs}
        lines={data.costs.map((c) => Copy.detail.costLine(c.conversationId, c.costCents))}
      />
      <List
        title={Copy.detail.issues}
        lines={data.issues.map((i) => Copy.detail.issueLine(i.conversationId, i.state, i.turns))}
      />
      <List
        title={Copy.detail.handoffs}
        lines={data.handoffs.map((h) => Copy.detail.handoffLine(h.conversationId, h.reason))}
      />
    </div>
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
