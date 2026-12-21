import { Lock } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { NavCopy } from '@/copy';
import { readActAs } from '@/lib/act-as';
import { cn } from '@/lib/utils';
import { inThread, Route } from '@/routes';
import { useCanSeeResults } from '../results/results-access';
import { NAV_ITEMS, type NavItem } from './nav-items';
import { ServiceStatus } from './service-status';
import { useSetupProgress } from './setup-progress';
import { SettingsGroup } from './settings-group';
import { ShortcutsSheet } from './shortcuts-sheet';
import { SignOutButton, TenantHeader } from './sidebar-parts';
import { ThemeToggle } from './theme-toggle';
import { useSidebar } from './use-sidebar';
import { useSignOut } from './use-sign-out';

export { TenantHeader } from './sidebar-parts';

const PHONE_HIDDEN = 'max-md:hidden';
/** A soft bar on the phone; from md a floating card on the stone ground (DESIGN.md, "Navegação"). */
export const NAV_FRAME =
  'fixed inset-x-0 bottom-0 z-10 rounded-t-3xl bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.25)] md:static md:inset-auto md:m-3 md:mr-0 md:flex md:w-64 md:shrink-0 md:flex-col md:gap-5 md:rounded-3xl md:px-3 md:py-5 md:shadow-card md:transition-[width] md:duration-200 motion-reduce:transition-none md:data-[collapsed=true]:w-[4.5rem]';
const ACTIVE_MARK = 'is-active';
// The "Mais" tab only shows on the phone, where these screens are reached from it.
const MORE_CHILDREN = [Route.results, Route.clinic];

/** "Mais" gives way to the group from md; Resultados is sidebar-only and not for the receptionist. */
export const hiddenClass = (to: string, canSeeResults: boolean) =>
  cn(
    to === Route.more && 'md:hidden',
    to === Route.results && (canSeeResults ? PHONE_HIDDEN : 'hidden'),
    to === Route.clinic && PHONE_HIDDEN,
    // H-209: the operator inside a client's panel sees only the settings screens.
    readActAs() && !ACT_AS_ROUTES.has(to) && 'hidden',
  );

const ACT_AS_ROUTES = new Set<string>([Route.agenda, Route.clinic, Route.more]);

/** Bottom bar on the phone, sidebar from md up (spec 10, "Navegação"); the sidebar folds to a rail. */
export function Navigation({ pending }: Readonly<{ pending: number }>) {
  const { pathname } = useLocation();
  const { collapsed, setCollapsed } = useSidebar(pathname);
  const fold = {
    collapsed,
    onToggle: () => {
      setCollapsed(!collapsed);
    },
  };
  return (
    <nav
      aria-label={NavCopy.label}
      data-collapsed={collapsed}
      className={cn(
        inThread(pathname) && PHONE_HIDDEN,
        NAV_FRAME,
        'md:overflow-x-hidden md:overflow-y-auto',
      )}
    >
      <TenantHeader fold={fold} />
      <NavList
        pending={pending}
        collapsed={collapsed}
        onExpand={() => {
          setCollapsed(false);
        }}
      />
      <SidebarFooter onHome={pathname === Route.home} />
    </nav>
  );
}

interface NavListProps {
  pending: number;
  collapsed: boolean;
  onExpand: () => void;
}

// Owner, 02/12/2026: the day-to-day screens open once the setup is done.
const LOCKED_IN_SETUP = new Set<string>([
  Route.conversations,
  Route.agenda,
  Route.customers,
  Route.results,
]);

function NavList({ pending, collapsed, onExpand }: Readonly<NavListProps>) {
  const canSeeResults = useCanSeeResults();
  const inSetup = useSetupProgress() !== null;
  return (
    <div className="md:grid md:gap-0.5">
      <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-0.5">
        {NAV_ITEMS.map((item) => (
          // From md "Mais" gives way to the "Mais" group below.
          <li key={item.to} className={hiddenClass(item.to, canSeeResults)}>
            {inSetup && LOCKED_IN_SETUP.has(item.to) ? (
              <LockedItem item={item} />
            ) : (
              <Item item={item} badge={item.to === Route.conversations ? pending : 0} />
            )}
          </li>
        ))}
      </ul>
      <div className="hidden md:block">
        <SettingsGroup collapsed={collapsed} onExpand={onExpand} />
      </div>
    </div>
  );
}

function SidebarFooter({ onHome }: Readonly<{ onHome: boolean }>) {
  const signOut = useSignOut();
  return (
    <div className="mt-auto hidden min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-2xl bg-muted p-2 md:grid rail:justify-items-center rail:p-1.5">
      {!onHome && <ServiceStatus className="px-1.5 pt-1.5 rail:p-0" />}
      {/* One row of icons, each named by aria-label and title: theme, shortcuts, Sair. */}
      <div className="flex items-center gap-0.5 rail:flex-col">
        <ThemeToggle />
        <ShortcutsSheet />
        <span className="flex-1 rail:hidden" />
        <SignOutButton onSignOut={signOut} />
      </div>
    </div>
  );
}

export const itemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'group relative flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground',
    'md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-full md:px-3.5 md:text-sm md:hover:bg-muted rail:justify-center rail:px-0',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    // Active: an ink pill (behind the icon on the phone, the whole row in the sidebar). Jade stays
    // the assistant's alone.
    isActive &&
      cn(
        ACTIVE_MARK,
        'font-semibold text-foreground md:bg-primary md:text-primary-foreground md:hover:bg-primary',
      ),
  );

/** The icon's pill: ink when the item is active on the phone; transparent in the sidebar. */
export const ICON_PILL =
  'grid h-8 w-14 place-items-center rounded-full transition-colors group-[.is-active]:bg-primary group-[.is-active]:text-primary-foreground md:h-auto md:w-auto md:group-[.is-active]:bg-transparent md:group-[.is-active]:text-inherit';

/** Shown but not usable until the setup ends; the title says why. */
function LockedItem({ item }: Readonly<{ item: NavItem }>) {
  const Icon = item.icon;
  return (
    <span
      role="link"
      aria-disabled="true"
      title={NavCopy.lockedInSetup}
      className={cn(
        itemClass({ isActive: false }),
        'cursor-not-allowed opacity-45 hover:bg-transparent hover:text-muted-foreground',
      )}
    >
      <span className={ICON_PILL}>
        <Icon className="size-[22px] md:size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="rail:sr-only">{item.label}</span>
      <Lock className="ml-auto size-3.5 max-md:hidden rail:hidden" aria-hidden="true" />
    </span>
  );
}

function Item({ item, badge }: Readonly<{ item: NavItem; badge: number }>) {
  const Icon = item.icon;
  // "Configuração" and (on the phone) Resultados have no tab of their own: they belong to "Mais".
  const { pathname } = useLocation();
  const underMore =
    item.to === Route.more && MORE_CHILDREN.some((route) => pathname.startsWith(route));
  return (
    <NavLink
      to={item.to}
      title={item.label}
      className={(state) => itemClass({ isActive: state.isActive || underMore })}
    >
      <span className={ICON_PILL}>
        <Icon className="size-[22px] md:size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="rail:sr-only">{item.label}</span>
      {badge > 0 && (
        <span className="absolute top-1 left-[calc(50%+8px)] min-w-5 rounded-full bg-sun px-1.5 text-center text-xs leading-5 font-semibold text-sun-ink ring-2 ring-card md:static md:ml-auto md:ring-0 rail:absolute rail:top-0 rail:right-0 rail:left-auto rail:ml-0 rail:ring-2">
          {badge}
        </span>
      )}
    </NavLink>
  );
}
