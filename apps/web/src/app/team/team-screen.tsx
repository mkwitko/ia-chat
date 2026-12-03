import { Lock, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';
import { Route } from '@/routes';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { TextField } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { useInvite, useInvitations, useMembers } from './team-api';
import { InviteRows } from './team-invites';
import { CARD, MemberRows, RoleSelect, TILE } from './team-lists';
import { TeamCopy as Copy, TeamRole } from './team-copy';

/** Spec 10, "Mais > Equipe": the owner invites, resends, revokes, changes roles and removes. */
export function TeamScreen() {
  const role = authClient.useActiveMember().data?.role;
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.more, label: CommonCopy.more }}
      bare
    >
      {role && role !== TeamRole.owner ? <OwnerOnly /> : <TeamContent />}
    </EditorScreen>
  );
}

function OwnerOnly() {
  return (
    <div className={`${CARD} justify-items-center py-12 text-center`}>
      <span className={TILE}>
        <Lock className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-lg font-semibold">{Copy.ownerOnly}</p>
      <p className="text-sm text-muted-foreground">{Copy.ownerOnlyHint}</p>
    </div>
  );
}

function TeamContent() {
  const members = useMembers();
  const invitations = useInvitations();
  if (members.isPending || invitations.isPending) return <ListSkeleton />;
  if (members.isError || invitations.isError)
    return (
      <LoadError
        message={Copy.loadFailed}
        onRetry={() => {
          void members.refetch();
          void invitations.refetch();
        }}
      />
    );
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="grid content-start gap-5 lg:col-span-2">
        <MemberRows items={members.data} />
        <InviteRows items={invitations.data} />
      </div>
      <InviteForm />
    </div>
  );
}

function useSendInvite(onSent: () => void) {
  const invite = useInvite();
  const send = (input: { email: string; role: string }) => {
    invite.mutate(input, {
      onSuccess: () => {
        onSent();
        toast.success(Copy.sent);
      },
      onError: () => notifyError(Copy.failed),
    });
  };
  return { send, pending: invite.isPending };
}

function InviteHeading() {
  return (
    <div className="flex items-center gap-4">
      <span className={TILE}>
        <UserPlus className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid gap-0.5">
        <h2 className="text-lg">{Copy.inviteHeading}</h2>
        <p className="text-sm text-muted-foreground">{Copy.inviteHint}</p>
      </div>
    </div>
  );
}

function InviteForm() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>(TeamRole.receptionist);
  const invite = useSendInvite(() => {
    setEmail('');
  });
  return (
    <form
      className={`${CARD} content-start gap-4 lg:sticky lg:top-6`}
      onSubmit={(event) => {
        event.preventDefault();
        invite.send({ email: email.trim().toLowerCase(), role });
      }}
    >
      <InviteHeading />
      <TextField
        id="team-email"
        label={Copy.email}
        value={email}
        onChange={setEmail}
        type="email"
        inputMode="email"
        autoComplete="off"
        required
        placeholder={Copy.emailPlaceholder}
      />
      <RoleSelect
        id="team-role"
        label={Copy.role}
        value={role}
        roles={[TeamRole.receptionist, TeamRole.professional]}
        onChange={setRole}
      />
      <Button type="submit" size="lg" className="w-full sm:w-fit" pending={invite.pending}>
        {Copy.send}
      </Button>
    </form>
  );
}
