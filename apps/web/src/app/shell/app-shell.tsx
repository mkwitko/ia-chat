import { useEffect, useRef } from 'react';
import * as m from 'motion/react-m';
import { Navigate, Outlet, useLocation } from 'react-router';
import { readActAs, type ActAs } from '@/lib/act-as';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { inThread, ownsHeight, Route } from '@/routes';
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
  if (actAs) return <Frame actAs={actAs} />;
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

function ReconnectingNotice() {
  return (
    <p role="status" className="bg-muted px-4 py-1 text-center text-xs text-muted-foreground">
      {InboxCopy.reconnecting}
    </p>
  );
}

function Frame({ actAs }: Readonly<{ actAs?: ActAs }>) {
  const { connected } = useInboxEvents();
  const [alert = null] = useServiceAlerts();
  const { pathname } = useLocation();
  // Início shows the same alert inside its status card: one status area per screen.
  const onHome = pathname === Route.home;
  const screenKey = screenKeyOf(pathname);
  const main = useScrollTop(screenKey);
  const pending = usePendingCount(useConversations().data?.filter(needsYou).length);
  return (
    <div className="flex h-dvh flex-col">
      {actAs && <ActAsBar actAs={actAs} />}
      {/* Only what stops the service; the way back to the setup lives in Início and Mais. */}
      {!onHome && alert && <AlertBar alert={alert} />}
      {!connected && <ReconnectingNotice />}
      <div className="flex min-h-0 flex-1">
        <Navigation pending={pending} />
        <main
          ref={main}
          // A column, so the setup guide's footer sits at the bottom even on a short page.
          className={cn(
            'flex min-h-0 min-w-0 flex-1 flex-col md:pb-0',
            // An open thread gives the screen a fixed height: only its message list scrolls.
            ownsHeight(pathname) ? 'overflow-hidden' : 'overflow-y-auto pb-20',
          )}
        >
          {/* Each screen rises in softly; a thread keeps its list (same key under Conversas). */}
          <m.div
            key={screenKey}
            className={cn('grow', ownsHeight(pathname) ? 'flex min-h-0 flex-col' : 'shrink-0')}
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
