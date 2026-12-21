import { useEffect, useRef } from 'react';
import * as m from 'motion/react-m';
import { Navigate, Outlet, useLocation } from 'react-router';
import { readActAs, type ActAs } from '@/lib/act-as';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { inThread, Route } from '@/routes';
import { useConversations } from '../inbox/inbox-api';
import { useOperatorProbe } from '../operator/operator-api';
import { InboxCopy } from '../inbox/inbox-copy';
import { needsYou } from '../inbox/conversations-screen';
import { useInboxEvents } from '../inbox/use-inbox-events';
import { ActAsBar } from './act-as-bar';
import { AlertBar } from './alert-bar';
import { AppBootSkeleton } from './boot-skeleton';
import { Navigation } from './navigation';
import { useServiceAlerts } from './use-service-alerts';

const PENDING_KEY = 'ca-pending';

function readPending(): number {
  try {
    return Number(localStorage.getItem(PENDING_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/** The Conversas counter keeps its last known value while the list loads (no blink to empty). */
function usePendingCount(current: number | undefined): number {
  if (current === undefined) return readPending();
  try {
    localStorage.setItem(PENDING_KEY, String(current));
  } catch {
    // Blocked storage: the counter just starts empty next time.
  }
  return current;
}

/** Signed-in frame: alert strip, navigation and the current screen. */
export function AppShell() {
  const session = authClient.useSession();
  // Subscribed here so the organization request starts with the session's, not after it.
  authClient.useActiveOrganization();
  const operator = useOperatorProbe();
  if (session.isPending) return <AppBootSkeleton />;
  if (!session.data) return <Navigate to={Route.login} replace />;
  const actAs = readActAs();
  if (actAs) return <ActAsFrame actAs={actAs} />;
  // Owner, 21/12/2026: an operator account lands on its own panel, never a consultório's.
  if (operator.isPending) return <AppBootSkeleton />;
  if (operator.data?.operator === true) return <Navigate to={Route.operator} replace />;
  // Signed in but no consultório yet (new account): create it first.
  if (!session.data.session.activeOrganizationId) return <Navigate to={Route.start} replace />;
  return <Frame />;
}

const screenKeyOf = (pathname: string) => (inThread(pathname) ? Route.conversations : pathname);

/** Each screen opens at its top, not at the scroll position the previous one had. */
function useScrollTop(screenKey: string) {
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
  }, [screenKey]);
  return main;
}

function Frame() {
  const { connected } = useInboxEvents();
  const [alert = null] = useServiceAlerts();
  const { pathname } = useLocation();
  // Início shows the same alert inside its status card: one status area per screen.
  const onHome = pathname === Route.home;
  const screenKey = screenKeyOf(pathname);
  const main = useScrollTop(screenKey);
  const pending = usePendingCount(useConversations().data?.filter(needsYou).length);
  return (
    <div className="flex h-full flex-col">
      {/* Only what stops the service; the way back to the setup lives in Início and Mais. */}
      {!onHome && alert && <AlertBar alert={alert} />}
      {!connected && (
        <p role="status" className="bg-muted px-4 py-1 text-center text-xs text-muted-foreground">
          {InboxCopy.reconnecting}
        </p>
      )}
      <div className="flex min-h-0 flex-1">
        <Navigation pending={pending} />
        <main
          ref={main}
          // A column, so the setup guide's footer sits at the bottom even on a short page.
          className={cn(
            'flex min-w-0 flex-1 flex-col overflow-y-auto md:pb-0',
            !inThread(pathname) && 'pb-20',
          )}
        >
          {/* Each screen rises in softly; a thread keeps its list (same key under Conversas). */}
          <m.div
            key={screenKey}
            className="shrink-0 grow"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Outlet />
          </m.div>
        </main>
      </div>
    </div>
  );
}

/**
 * H-209: the operator inside a client's panel. No conversations nor live events (the API refuses
 * them to the operator); the bar says whose panel it is and leads back to the operator screen.
 */
function ActAsFrame({ actAs }: Readonly<{ actAs: ActAs }>) {
  const { pathname } = useLocation();
  const main = useScrollTop(pathname);
  if (!ACT_AS_OPEN.some((prefix) => pathname.startsWith(prefix))) {
    return <Navigate to={Route.clinic} replace />;
  }
  return (
    <div className="flex h-full flex-col">
      <ActAsBar actAs={actAs} />
      <div className="flex min-h-0 flex-1">
        <Navigation pending={0} />
        <main ref={main} className="flex min-w-0 flex-1 flex-col overflow-y-auto pb-20 md:pb-0">
          <div className="shrink-0 grow">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

const ACT_AS_OPEN = [Route.agenda, Route.more];
