import { ArrowUp, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { useActiveRole } from '@/lib/active-role';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { TeamRole } from '../team/team-copy';
import { useConfigGaps } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** H-276: the way in on Início, shaped like the chat's own field. Owner only. */
export function ConfigChatInvite({ className }: Readonly<{ className?: string }>) {
  const owner = useActiveRole() === TeamRole.owner;
  const { gaps = [], tips = [] } = useConfigGaps(owner).data ?? {};
  const missing = gaps.length;
  if (!owner) return null;
  return (
    <Link
      to={Route.configChat}
      className={cn(
        'mx-4 flex min-h-18 items-center gap-3 rounded-3xl bg-card p-3 shadow-card transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:mx-0',
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <Sparkles className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{Copy.inviteTitle}</span>
        <span className="text-sm text-pretty text-muted-foreground">
          {missing > 0 ? Copy.missing(missing) : (tips[0]?.text ?? Copy.inviteExample)}
        </span>
      </span>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
        <ArrowUp className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}
