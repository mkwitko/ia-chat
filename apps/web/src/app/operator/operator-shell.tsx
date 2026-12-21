import { NavLink, Navigate, Outlet } from 'react-router';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { BrandMark } from '../brand-mark';
import { AppBootSkeleton } from '../shell/boot-skeleton';
import { SignOutButton } from '../shell/sidebar-parts';
import { ThemeToggle } from '../shell/theme-toggle';
import { useSignOut } from '../shell/use-sign-out';
import { useOperatorProbe } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

const LINKS = [
  { to: Route.operator, label: Copy.navClients },
  { to: Route.operatorLogs, label: Copy.navLogs },
] as const;

/**
 * Owner, 21/12/2026: an operator account has its own panel, not a consultório's. The API still
 * answers 403 to anyone else; this only picks the frame.
 */
export function OperatorShell() {
  const session = authClient.useSession();
  const probe = useOperatorProbe();
  if (session.isPending || (session.data && probe.isPending)) return <AppBootSkeleton />;
  if (!session.data) return <Navigate to={Route.login} replace />;
  if (probe.data?.operator !== true) return <Navigate to={Route.home} replace />;
  return (
    <div className="flex h-full flex-col">
      <OperatorBar />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

function OperatorBar() {
  const signOut = useSignOut();
  return (
    <header className="flex items-center gap-4 bg-card px-4 py-2 shadow-card">
      <BrandMark size={28} />
      <span className="font-semibold">{Copy.panelName}</span>
      <nav aria-label={Copy.panelName} className="flex flex-1 gap-1">
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end
            className={({ isActive }) =>
              cn(
                'rounded-lg px-3 py-2 text-sm',
                isActive ? 'bg-muted font-semibold' : 'hover:bg-muted',
              )
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
      <ThemeToggle />
      <SignOutButton onSignOut={signOut} />
    </header>
  );
}
