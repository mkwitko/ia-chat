import { CopyEmail } from './copy-email';
import type { ClientRow } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';
import { planUntil } from './plan-label';

/** The chosen client above its actions: who, how to reach them, and until when the plan holds. */
export function ClientHeader({ client }: Readonly<{ client: ClientRow }>) {
  const others = client.members.filter((m) => m.email !== client.ownerEmail);
  return (
    <header className="grid gap-1 rounded-xl bg-card p-4 shadow-card">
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
    </header>
  );
}
