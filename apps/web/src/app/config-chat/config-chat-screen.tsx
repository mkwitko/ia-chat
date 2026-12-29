import { AssistantRuntimeProvider, useLocalRuntime, type ThreadMessage } from '@assistant-ui/react';
import { ChevronLeft, SquarePen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { ThreadSkeleton } from '@/components/ui/skeleton';
import { useActiveRole } from '@/lib/active-role';
import { authClient } from '@/lib/auth-client';
import { Route } from '@/routes';
import { TeamRole } from '../team/team-copy';
import type { AskState } from './ask-chat';
import { configChatAdapter } from './chat-adapter';
import { openingParts, Role } from './chat-model';
import { resetSession, sessionOf } from './chat-session';
import { focusField } from './chat-field';
import { ChatThread } from './chat-thread';
import { useConfigGaps, type ConfigGap } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';
import { dictation } from './dictation';

/** H-276: one chat to see what is missing, ask how things are and change them. Owner only. */
export function ConfigChatScreen() {
  const role = useActiveRole();
  const account = authClient.useActiveOrganization().data?.id;
  const gaps = useConfigGaps(role === TeamRole.owner);
  const [round, setRound] = useState(0);
  if (role && role !== TeamRole.owner) return <Navigate to={Route.home} replace />;
  return (
    <section className="flex h-full min-h-0 w-full flex-1 flex-col">
      <Header
        onRestart={() => {
          resetSession();
          setRound((current) => current + 1);
        }}
      />
      {!role || gaps.isPending ? (
        <ThreadSkeleton />
      ) : (
        <Chat key={round} account={account ?? ''} gaps={gaps.data?.gaps} />
      )}
    </section>
  );
}

function Header({ onRestart }: Readonly<{ onRestart: () => void }>) {
  return (
    <header className="flex min-h-14 items-center gap-2 px-2 py-1 md:px-4">
      <Button asChild variant="ghost" size="icon" className="bg-transparent">
        <Link to={Route.home} aria-label={Copy.back}>
          <ChevronLeft className="size-6" aria-hidden="true" />
        </Link>
      </Button>
      <h1 className="min-w-0 flex-1 truncate text-lg">{Copy.title}</h1>
      <Button variant="ghost" size="icon" aria-label={Copy.restart} onClick={onRestart}>
        <SquarePen aria-hidden="true" />
      </Button>
    </header>
  );
}

/** What a settings screen sent along ("Mudar pelo chat"). */
const askedOf = (state: unknown): AskState => (state instanceof Object ? state : {});

/** A reply cut by leaving the screen is dropped; the question stays. */
const finished = (messages: readonly ThreadMessage[]) =>
  messages
    .filter((message) => message.content.length > 0)
    .map(({ id, role, content }) => ({ id, role, content }));

function Chat({ account, gaps }: Readonly<{ account: string; gaps: ConfigGap[] | undefined }>) {
  // Read once: the list refreshes after each change, the opening does not.
  const [initialMessages] = useState(() => {
    const kept = sessionOf(account).messages;
    return kept.length > 0 ? kept : [{ role: Role.assistant, content: openingParts(gaps) }];
  });
  const state: unknown = useLocation().state;
  const { draft, topic } = askedOf(state);
  const navigate = useNavigate();
  const runtime = useLocalRuntime(configChatAdapter, {
    initialMessages,
    ...(dictation ? { adapters: { dictation } } : {}),
  });
  useEffect(() => {
    const session = sessionOf(account);
    return runtime.thread.subscribe(() => {
      session.messages = finished(runtime.thread.getState().messages);
    });
  }, [runtime, account]);
  useEffect(() => {
    if (!draft) return;
    runtime.thread.composer.setText(draft);
    focusField();
  }, [runtime, draft]);
  // Used once: a reload or "Nova conversa" must not open the same subject again.
  useEffect(() => {
    if (state) void navigate('.', { replace: true, state: null });
  }, [navigate, state]);
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatThread topic={topic} />
    </AssistantRuntimeProvider>
  );
}
