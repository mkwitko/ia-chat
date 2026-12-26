import { ChevronLeft } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { ThreadSkeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { Route } from '@/routes';
import { ReplySlot } from './composer';
import { ControlBar, ControlHint } from './control-bar';
import { PersonalButton } from './personal-contact';
import { displayName } from './conversation-row';
import { HandoffBanner } from './handoff-banner';
import { JourneyHint } from './journey-hint';
import { DraftCard } from './draft-card';
import { InboxState, useConversation, useMarkRead, type ConversationDetail } from './inbox-api';
import { ConversationCopy as Copy } from './inbox-copy';
import { LoadError } from './query-states';
import { StateBadge } from './state-badge';
import { Timeline } from './timeline';
import { BookingLinkButton } from '../customers/booking-link-button';

const NOT_FOUND = 404;

/** Spec 10, "Conversa": messages, control bar, draft for approval and the composer. */
export function ConversationScreen() {
  const { id = '' } = useParams();
  const conversation = useConversation(id);
  const notFound =
    conversation.error instanceof ApiError && conversation.error.status === NOT_FOUND;
  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-background">
      <Header detail={conversation.data} />
      {conversation.isPending && <ThreadSkeleton />}
      {conversation.isError && (
        <LoadError
          message={notFound ? Copy.notFound : Copy.loadFailed}
          onRetry={() => void conversation.refetch()}
        />
      )}
      {/* The key: nothing typed for one patient may stay on screen for the next. */}
      {conversation.data && <Body key={conversation.data.id} detail={conversation.data} />}
    </section>
  );
}

/** The banner already says why it needs you, and the draft card says it awaits approval. */
const showBadge = (detail: ConversationDetail) =>
  !detail.handoffReason && detail.state !== InboxState.awaitingApproval;

function Header({ detail }: Readonly<{ detail: ConversationDetail | undefined }>) {
  return (
    <header className="flex min-h-14 items-center gap-2 border-b bg-card px-2 py-1 md:px-4 lg:px-6">
      <Link
        to={Route.conversations}
        aria-label={Copy.back}
        className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-muted lg:hidden"
      >
        <ChevronLeft className="size-6" aria-hidden="true" />
      </Link>
      {detail && (
        <>
          <div className="grid min-w-0 flex-1">
            <h1 className="truncate text-lg">{displayName(detail)}</h1>
            <div className="flex min-w-0 flex-wrap gap-x-3">
              <ControlHint control={detail.control} personal={detail.personal} />
              <JourneyHint stage={detail.journeyStage} />
            </div>
          </div>
          {showBadge(detail) && (
            <span className="max-sm:hidden">
              <StateBadge state={detail.state} />
            </span>
          )}
          <BookingLinkButton contactId={detail.contactId} compact />
          {!detail.personal && <PersonalButton conversationId={detail.id} />}
          <ControlBar conversationId={detail.id} control={detail.control} />
        </>
      )}
    </header>
  );
}

function Body({ detail }: Readonly<{ detail: ConversationDetail }>) {
  const markRead = useMarkRead(detail.id);
  const { mutate } = markRead;
  const unread = detail.unreadCount;
  useEffect(() => {
    if (unread > 0) mutate();
  }, [unread, mutate]);
  const end = useRef<HTMLDivElement>(null);
  // The id, not the count: the API caps the thread, so the count stops changing.
  const newest = detail.messages.at(-1)?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [newest]);
  return (
    <>
      {detail.handoffReason && <HandoffBanner reason={detail.handoffReason} phone={detail.phone} />}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Timeline {...detail} name={displayName(detail)} />
        <div ref={end} />
      </div>
      <AnimatePresence initial={false}>
        {detail.draft && (
          <m.div
            key={detail.draft.turnId}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            <DraftCard conversationId={detail.id} draft={detail.draft} />
          </m.div>
        )}
      </AnimatePresence>
      <ReplySlot conversationId={detail.id} hasDraft={detail.draft !== null} />
    </>
  );
}
