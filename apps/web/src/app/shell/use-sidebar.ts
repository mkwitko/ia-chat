import { useState } from 'react';
import { Route } from '@/routes';

// The desktop sidebar folds to an icon rail (owner, 30/11/2026). Two stored choices: one for the
// screens that need the width (Conversas: list and thread; Agenda: the week grid, owner
// 02/12/2026), which start folded, and one for every other screen, which starts open.
export const SidebarKey = { regular: 'ca-sidebar', split: 'ca-sidebar-split' } as const;
type SidebarKey = (typeof SidebarKey)[keyof typeof SidebarKey];
const COLLAPSED = 'collapsed';
const EXPANDED = 'expanded';
const DEFAULT_COLLAPSED: Record<SidebarKey, boolean> = {
  [SidebarKey.regular]: false,
  [SidebarKey.split]: true,
};

const WIDE_SCREENS = [Route.conversations, Route.agenda];

/** Screens that need the width: the sidebar starts as a rail there (DESIGN.md, spec 10). */
export const isSplitScreen = (pathname: string) =>
  WIDE_SCREENS.some((route) => pathname.startsWith(route));

const keyOf = (pathname: string): SidebarKey =>
  isSplitScreen(pathname) ? SidebarKey.split : SidebarKey.regular;

export function readCollapsed(pathname: string): boolean {
  const key = keyOf(pathname);
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? DEFAULT_COLLAPSED[key] : stored === COLLAPSED;
  } catch {
    return DEFAULT_COLLAPSED[key];
  }
}

function store(key: SidebarKey, collapsed: boolean) {
  try {
    localStorage.setItem(key, collapsed ? COLLAPSED : EXPANDED);
  } catch {
    // Blocked storage: the choice lasts until the page closes.
  }
}

/** Folded or open for the current screen, and the way to change (and keep) it. */
export function useSidebar(pathname: string) {
  const key = keyOf(pathname);
  const [state, setState] = useState(() => ({
    [SidebarKey.regular]: readCollapsed(Route.home),
    [SidebarKey.split]: readCollapsed(Route.conversations),
  }));
  const collapsed = state[key];
  const setCollapsed = (next: boolean) => {
    store(key, next);
    setState({ ...state, [key]: next });
  };
  return { collapsed, setCollapsed };
}
