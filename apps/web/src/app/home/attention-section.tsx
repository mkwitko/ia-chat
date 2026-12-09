import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { customerPath, Route } from '@/routes';
import { RiseItem } from '../screens/rise';
import { ConversationRow } from '../inbox/conversation-row';
import { InboxState } from '../inbox/inbox-api';
import { DepositsCopy } from '../deposits/deposits-copy';
import { usePendingDepositCount } from '../deposits/deposits-api';
import { CardList } from '../screens/section';
import { Folded } from '../screens/folded';
import { HomeCopy as Copy } from './home-copy';
import type { HomeView } from './home-api';
import { UnhappyRow } from './unhappy-row';

export const hasAttention = ({ attention, toConfirm, notBooked }: HomeView) =>
  attention.conversations.length > 0 ||
  attention.drafts > 0 ||
  attention.unanswered > 0 ||
  attention.toMark.length > 0 ||
  attention.endingPackages.length > 0 ||
  attention.unhappy.length > 0 ||
  toConfirm.length > 0 ||
  notBooked.recoverable > 0;

export const ROW_LINK =
  'flex min-h-14 items-center gap-3 px-4 py-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

function CountLink({ to, label }: Readonly<{ to: string; label: string }>) {
  return (
    <li>
      <Link to={to} className={`${ROW_LINK} font-medium`}>
        <span className="flex-1">{label}</span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** The count lines under the conversations, only those with something in them. */
function countsOf({ attention, toConfirm, notBooked }: HomeView, deposits: number) {
  const ending = attention.endingPackages;
  // Drafts already listed as conversation rows are not counted twice.
  const listedDrafts = attention.conversations.filter(
    (item) => item.state === InboxState.awaitingApproval,
  ).length;
  return [
    {
      to: Route.conversations,
      show: attention.drafts > listedDrafts,
      label: Copy.drafts(attention.drafts - listedDrafts),
    },
    { to: Route.deposits, show: deposits > 0, label: DepositsCopy.pending(deposits) },
    { to: Route.agenda, show: toConfirm.length > 0, label: Copy.toConfirm(toConfirm.length) },
    {
      to: Route.knowledge,
      show: attention.unanswered > 0,
      label: Copy.unanswered(attention.unanswered),
    },
    {
      to: Route.customers,
      show: notBooked.recoverable > 0,
      label: Copy.notBooked(notBooked.recoverable),
    },
    // Research 09 #7: one client opens that client; several open the list.
    {
      to: ending.length === 1 && ending[0] ? customerPath(ending[0].contactId) : Route.customers,
      show: ending.length > 0,
      label: Copy.ending(ending.length),
    },
  ].filter((item) => item.show);
}

/** Everything the section below lists, so the card above says the same number. */
export function useOthers(home: HomeView, skipId: string | undefined) {
  const conversations = home.attention.conversations.filter((item) => item.id !== skipId);
  const counts = countsOf(home, usePendingDepositCount());
  const { unhappy } = home.attention;
  return {
    conversations,
    counts,
    unhappy,
    total: conversations.length + counts.length + unhappy.length,
  };
}

/** The next-action card already holds one conversation; the rest wait here, open when they hold people. */
export function AttentionSection({
  home,
  skipId,
}: Readonly<{ home: HomeView; skipId?: string | undefined }>) {
  const { conversations, counts, unhappy, total } = useOthers(home, skipId);
  if (total === 0) return null;
  return (
    <Folded
      title={Copy.othersHeading}
      count={total}
      open={conversations.length + unhappy.length > 0}
    >
      <CardList>
        {conversations.map((item, index) => (
          <RiseItem key={item.id} index={index}>
            <ConversationRow item={item} inNeedsYouList />
          </RiseItem>
        ))}
        {unhappy.map((item) => (
          <UnhappyRow key={item.id} item={item} />
        ))}
        {counts.map((item) => (
          <CountLink key={item.label} to={item.to} label={item.label} />
        ))}
      </CardList>
    </Folded>
  );
}
