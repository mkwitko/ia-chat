import {
  CalendarDays,
  ChartNoAxesColumn,
  House,
  Menu,
  Store,
  MessageSquare,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { NavCopy } from '@/copy';
import { Route } from '@/routes';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

// Lean MVP: Início, Conversas, Agenda, Clientes and "Mais"; Resultados and Meu consultório only in
// the sidebar (the phone reaches them from "Mais", which keeps the bar at five items).
export const NAV_ITEMS: readonly NavItem[] = [
  { to: Route.home, label: NavCopy.home, icon: House },
  { to: Route.conversations, label: NavCopy.conversations, icon: MessageSquare },
  { to: Route.agenda, label: NavCopy.agenda, icon: CalendarDays },
  { to: Route.customers, label: NavCopy.customers, icon: Users },
  { to: Route.results, label: NavCopy.results, icon: ChartNoAxesColumn },
  // Owner, 02/12/2026: Meu consultório out of "Mais", up with the main items (sidebar only).
  { to: Route.clinic, label: NavCopy.clinic, icon: Store },
  { to: Route.more, label: NavCopy.more, icon: Menu },
];
