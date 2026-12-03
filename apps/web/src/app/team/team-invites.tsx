import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useInvite, useRevoke, type Invitation } from './team-api';
import { askDanger, CARD, fail, ROW, TILE } from './team-lists';
import { ROLE_LABEL, TeamCopy as Copy } from './team-copy';

/** Pending invitations: a card with the list, or a centred card saying where they will appear. */
export function InviteRows({ items }: Readonly<{ items: Invitation[] }>) {
  return (
    <section className={CARD}>
      <div className="flex items-center gap-4">
        <span className={TILE}>
          <MailCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h2 className="text-lg">{Copy.invitesHeading}</h2>
      </div>
      {items.length === 0 ? (
        <div className="grid justify-items-center gap-1 rounded-xl bg-muted/50 px-4 py-8 text-center">
          <p className="font-medium">{Copy.noInvites}</p>
          <p className="max-w-sm text-sm text-muted-foreground">{Copy.noInvitesHint}</p>
        </div>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id}>
              <InviteRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function InviteRow({ item }: Readonly<{ item: Invitation }>) {
  const invite = useInvite();
  const revoke = useRevoke();
  const expired = new Date(item.expiresAt) <= new Date();
  const onRevoke = () => {
    askDanger(Copy.revokeConfirm, Copy.revoke, () => {
      revoke.mutate(item.id, { onSuccess: () => toast.success(Copy.revoked), onError: fail });
    });
  };
  return (
    <div className={ROW}>
      <div className="min-w-0">
        <p className="truncate font-semibold">{item.email}</p>
        <p className="text-sm text-muted-foreground">
          {ROLE_LABEL[item.role] ?? item.role} · {expired ? Copy.expired : Copy.pending}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          variant="ghost"
          pending={invite.isPending}
          onClick={() => {
            invite.mutate(
              { email: item.email, role: item.role, resend: true },
              { onSuccess: () => toast.success(Copy.resent), onError: fail },
            );
          }}
        >
          {Copy.resend}
        </Button>
        <Button variant="ghost" className="text-danger" onClick={onRevoke}>
          {Copy.revoke}
        </Button>
      </div>
    </div>
  );
}
