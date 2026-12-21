import { Navigate, Outlet, useParams } from 'react-router';
import { useMedia, WIDE_QUERY } from '@/lib/use-media';
import { conversationPath } from '@/routes';
import { cn } from '@/lib/utils';
import { ConversationsScreen, needsYou } from './conversations-screen';
import { useConversations } from './inbox-api';
import { InboxCopy } from './inbox-copy';

/**
 * Conversas: on the phone the list and the thread are separate screens; from lg they sit side by
 * side, like WhatsApp Web, so the secretary answers without losing her place in the list.
 */
const ONLY_WIDE = 'hidden lg:block';

export function InboxLayout() {
  const { id } = useParams();
  // No conversation at all: no list beside an empty pane, the empty state takes the whole page.
  const conversations = useConversations().data;
  const empty = !id && conversations?.length === 0;
  if (empty) return <ConversationsScreen />;
  return (
    <div className="h-full min-h-0 flex-1 lg:grid lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-3 lg:p-3">
      <div
        className={cn(
          'lg:h-full lg:overflow-y-auto lg:rounded-xl lg:bg-card lg:shadow-card',
          id && ONLY_WIDE,
        )}
      >
        <ConversationsScreen />
      </div>
      <div
        className={cn(
          'h-full min-h-0 lg:overflow-hidden lg:rounded-xl lg:shadow-card',
          !id && ONLY_WIDE,
        )}
      >
        <Outlet />
      </div>
    </div>
  );
}

/**
 * Right pane with no conversation open (lg only): opens the first one that needs the
 * professional, so the wide screen starts at work instead of at an instruction.
 */
export function NoConversation() {
  const wide = useMedia(WIDE_QUERY);
  const { data, isPending } = useConversations();
  const first = data?.find(needsYou);
  if (isPending) return null;
  if (wide && first) return <Navigate to={conversationPath(first.id)} replace />;
  return (
    <div className="grid h-full place-items-center px-8">
      <p className="max-w-xs text-center text-sm text-balance text-muted-foreground">
        {InboxCopy.pickOne}
      </p>
    </div>
  );
}
