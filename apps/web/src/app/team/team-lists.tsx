import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { confirmThen, questionOf } from '@/components/ui/confirm-dialog';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';
import { useChangeRole, useRemoveMember, type Member } from './team-api';
import { ROLE_LABEL, TeamCopy as Copy, TeamRole } from './team-copy';

const SELECT =
  'h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring dark:bg-input/30';
export const ROW = 'flex flex-wrap items-center justify-between gap-3 py-4';
export const CARD = 'grid content-start gap-2 rounded-2xl bg-card p-5 shadow-card md:p-6';
export const TILE =
  'grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink';
const PICKABLE = [TeamRole.receptionist, TeamRole.professional];
export const fail = () => notifyError(Copy.failed);

interface RoleSelectProps {
  id: string;
  label: string;
  value: string;
  roles: readonly string[];
  onChange: (role: string) => void;
}

export function RoleSelect({ id, label, value, roles, onChange }: Readonly<RoleSelectProps>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className={SELECT}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {roles.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABEL[role] ?? role}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Red confirmation for what cannot be undone, then `run`. */
export function askDanger(question: string, confirm: string, run: () => void) {
  confirmThen({ ...questionOf(question), confirm, destructive: true }, run);
}

export function MemberRows({ items }: Readonly<{ items: Member[] }>) {
  const me = authClient.useSession().data?.user.id;
  return (
    <section className={CARD}>
      <div className="flex items-center gap-4">
        <span className={TILE}>
          <Users className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h2 className="text-lg">{Copy.membersHeading}</h2>
      </div>
      <ul className="divide-y">
        {items.map((member) => (
          <li key={member.id}>
            <MemberRow member={member} isMe={member.user.id === me} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberRow({ member, isMe }: Readonly<{ member: Member; isMe: boolean }>) {
  const editable = member.role !== TeamRole.owner && !isMe;
  return (
    <div className={ROW}>
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-muted font-semibold text-muted-foreground"
        >
          {Array.from(member.user.name.trim()).slice(0, 1).join('').toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">
            {member.user.name}
            {isMe && <span className="font-normal text-muted-foreground"> ({Copy.you})</span>}
          </p>
          <p className="truncate text-sm text-muted-foreground">{member.user.email}</p>
        </div>
      </div>
      {editable ? (
        <MemberControls member={member} />
      ) : (
        <span className="rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
          {ROLE_LABEL[member.role] ?? member.role}
        </span>
      )}
    </div>
  );
}

function MemberControls({ member }: Readonly<{ member: Member }>) {
  const change = useChangeRole();
  const remove = useRemoveMember();
  return (
    <div className="flex items-end gap-2">
      <select
        aria-label={Copy.roleOf(member.user.name)}
        className={`${SELECT} w-auto`}
        value={member.role}
        onChange={(event) => {
          change.mutate(
            { memberId: member.id, role: event.target.value },
            { onSuccess: () => toast.success(Copy.roleChanged), onError: fail },
          );
        }}
      >
        {PICKABLE.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABEL[role]}
          </option>
        ))}
      </select>
      <Button
        variant="ghost"
        className="text-danger"
        onClick={() => {
          askDanger(Copy.removeConfirm(member.user.name), Copy.removeAction, () => {
            remove.mutate(member.id, {
              onSuccess: () => toast.success(Copy.removed),
              onError: fail,
            });
          });
        }}
      >
        {Copy.removeMember}
      </Button>
    </div>
  );
}
