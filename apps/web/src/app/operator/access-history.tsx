import { type AccessGrant } from './access-api';
import { AccessCopy as Copy } from './access-copy';

function stateOf(grant: AccessGrant, now: Date): string {
  if (grant.endedAt) return Copy.history.endedAt(grant.endedAt);
  if (new Date(grant.expiresAt) > now) return Copy.history.running;
  return Copy.history.expiredAt(grant.expiresAt);
}

/** Recent grants to this client, newest first: who, why, and how each one ended. */
export function AccessHistory({ grants }: Readonly<{ grants: AccessGrant[] }>) {
  const now = new Date();
  return (
    <div className="grid gap-1 text-sm">
      <h3 className="font-semibold">{Copy.history.heading}</h3>
      {grants.length === 0 && <p className="text-muted-foreground">{Copy.history.none}</p>}
      <ul className="grid gap-2">
        {grants.map((grant) => (
          <li key={grant.grantedAt} className="grid gap-0.5 border-b pb-2 last:border-0">
            <span>{Copy.history.line(grant.operatorEmail, grant.reason, grant.grantedAt)}</span>
            <span className="text-xs text-muted-foreground">{stateOf(grant, now)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
