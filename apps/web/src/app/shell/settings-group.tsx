import { ChevronDown, Settings } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { NavCopy } from '@/copy';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import type { MoreRow } from '../screens/more-item-link';
import { MoreRowCopy } from '../screens/more-item-link';
import { useSettingsRows } from '../screens/settings-rows';

const ROW =
  'relative flex min-h-11 items-center gap-2 rounded-full pr-3 pl-[2.625rem] text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
// A quiet pill for the active page: the ink pill belongs to the main items (DESIGN.md, "Navegação").
const ACTIVE = 'font-semibold text-foreground bg-muted';

// Meu consultório has its own main item now (owner, 02/12/2026).
const isSettingsPath = (pathname: string) =>
  (pathname.startsWith(Route.more) && !pathname.startsWith(Route.clinic)) ||
  pathname.startsWith(Route.operator);

/** Opens by itself when a settings page becomes active; the owner can still fold it. */
function useOpen(active: boolean) {
  const [open, setOpen] = useState(active);
  const [wasActive, setWasActive] = useState(active);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setOpen(true);
  }
  return [open, setOpen] as const;
}

interface GroupProps {
  /** The sidebar is folded to its rail: the group shows as its icon, and opening it opens the sidebar. */
  collapsed: boolean;
  onExpand: () => void;
}

/** Sidebar "Configurações": the settings pages, folded under the main items (owner, 26/11/2026). */
export function SettingsGroup({ collapsed, onExpand }: Readonly<GroupProps>) {
  const active = isSettingsPath(useLocation().pathname);
  const [open, setOpen] = useOpen(active);
  const listId = useId();
  const rows = useSettingsRows().filter((row) => row.to !== Route.clinic);
  const waiting = rows.some((row) => Boolean(row.badge));
  const toggle = () => {
    if (collapsed) onExpand();
    setOpen(collapsed || !open);
  };
  return (
    <div className="grid gap-0.5">
      <GroupButton
        expanded={open && !collapsed}
        listId={listId}
        active={active}
        waiting={waiting}
        onClick={toggle}
      />
      <AnimatePresence initial={false}>
        {open && (
          <m.ul
            id={listId}
            key="rows"
            className="grid gap-0.5 overflow-hidden rail:hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            {rows.map((row) => (
              <li key={row.label}>
                <SettingsLink row={row} />
              </li>
            ))}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

interface GroupButtonProps {
  expanded: boolean;
  listId: string;
  active: boolean;
  /** A settings page has something waiting: a sun dot on the gear in the rail. */
  waiting: boolean;
  onClick: () => void;
}

function GroupButton({ expanded, listId, active, waiting, onClick }: Readonly<GroupButtonProps>) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={listId}
      title={NavCopy.settings}
      onClick={onClick}
      className={cn(
        'relative flex min-h-11 items-center gap-3 rounded-full px-3.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground rail:justify-center rail:px-0',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        active && 'font-medium text-foreground',
      )}
    >
      <Settings className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex-1 text-left rail:sr-only">{NavCopy.settings}</span>
      {waiting && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-3 hidden size-2.5 rounded-full bg-sun ring-2 ring-card rail:block"
        />
      )}
      <ChevronDown
        className={cn(
          'size-4 transition-transform motion-reduce:transition-none rail:hidden',
          expanded && 'rotate-180',
        )}
        aria-hidden="true"
      />
    </button>
  );
}

function SettingsLink({ row }: Readonly<{ row: MoreRow }>) {
  if (!row.to) return null;
  return (
    <NavLink to={row.to} className={({ isActive }) => cn(ROW, isActive && ACTIVE)}>
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
      {row.badge ? (
        <span className="rounded-full bg-sun px-1.5 text-xs leading-5 font-semibold text-sun-ink">
          <span className="sr-only">{MoreRowCopy.waiting} </span>
          {row.badge}
        </span>
      ) : null}
    </NavLink>
  );
}
