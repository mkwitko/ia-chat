import type { Db } from '@app/db';
import { Role } from '../auth/access.ts';

// H-168: the operator sees the account's e-mails (account data, not patient data) to contact the
// client. They are never logged, and only /api/operator/* (requireOperator) returns them.

export interface Member {
  email: string;
  role: string;
}

interface Membership {
  userId: string;
  role: string;
}

/** Owner first, then the others by e-mail. */
export async function memberEmails(db: Db, memberships: Membership[]): Promise<Member[]> {
  const users = await db.client.user.findMany({
    where: { id: { in: memberships.map((m) => m.userId) } },
    select: { id: true, email: true },
  });
  const members = memberships.flatMap((m) => {
    const email = users.find((u) => u.id === m.userId)?.email;
    return email ? [{ email, role: m.role }] : [];
  });
  const rank = (m: Member) => (m.role === Role.owner ? 0 : 1);
  return members.toSorted((a, b) => rank(a) - rank(b) || a.email.localeCompare(b.email));
}
