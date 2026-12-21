import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { MoreCopy, NavCopy, PRODUCT_NAME } from '@/copy';
import { readActAs } from '@/lib/act-as';
import { authClient } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { BrandMark } from '../brand-mark';

const QUIET_BUTTON =
  'flex min-h-11 items-center gap-3 rounded-full text-sm text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

interface FoldProps {
  collapsed: boolean;
  onToggle: () => void;
}

/** The clinic's name (a bar while it loads, so nothing below moves when it arrives). */
export function TenantHeader({ fold }: Readonly<{ fold?: FoldProps }>) {
  const organization = authClient.useActiveOrganization();
  // H-209: inside a client's panel the header names the client, not the operator's own account.
  const name = readActAs()?.name ?? organization.data?.name;
  return (
    <div className="hidden items-center gap-2.5 pl-2 md:flex rail:flex-col rail:pl-0">
      <BrandMark size={28} />
      <div className="min-w-0 flex-1 rail:hidden">
        {name || !organization.isPending ? (
          <p className="truncate text-sm font-semibold">{name ?? PRODUCT_NAME}</p>
        ) : (
          <Skeleton className="my-1 h-3.5 w-3/4" />
        )}
      </div>
      {fold && <FoldButton {...fold} />}
    </div>
  );
}

/** Folds the sidebar to its icon rail and back; the choice is kept (use-sidebar.ts). */
function FoldButton({ collapsed, onToggle }: Readonly<FoldProps>) {
  const label = collapsed ? NavCopy.expand : NavCopy.collapse;
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={!collapsed}
      title={label}
      onClick={onToggle}
      className={`${QUIET_BUTTON} size-11 shrink-0 justify-center hover:bg-muted hover:text-foreground`}
    >
      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

/** Sair, an icon at the foot of the sidebar: quiet until hovered, then the danger tone. */
export function SignOutButton({ onSignOut }: Readonly<{ onSignOut: () => void }>) {
  return (
    <button
      type="button"
      onClick={onSignOut}
      aria-label={MoreCopy.signOut}
      title={MoreCopy.signOut}
      className={`${QUIET_BUTTON} size-11 justify-center hover:bg-danger-soft hover:text-danger`}
    >
      <LogOut className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
