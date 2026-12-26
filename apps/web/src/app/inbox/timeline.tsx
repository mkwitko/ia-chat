import { MessageCircle } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { RiseItem } from '../screens/rise';
import { cn } from '@/lib/utils';
import { shortTime } from './conversation-row';
import {
  Author,
  Control,
  MediaState,
  type ConversationDetail,
  type ControlEvent,
  type MessageView,
} from './inbox-api';
import { LearnDialog } from './learn-dialog';
import { LearnCopy } from './learn-copy';
import type { LearnTarget } from './learn-api';
import { MessageMedia } from './message-media';
import { RescheduleNotice, type ChatRescheduleView } from './chat-reschedule';
import { PersonalCopy, PersonalSuggestion } from './personal-contact';
import { AuthorCopy, ConversationCopy as Copy, TypePreview } from './inbox-copy';

// Spec 10, "Conversa": authorship by label and position, never by color alone (RN-55).

const Reason = {
  ownerEcho: 'owner_echo',
  agentHandoff: 'agent_handoff',
  safety: 'safety',
  system: 'system',
  personal: 'personal',
  looksPersonal: 'looks_personal',
} as const;
const AUDIO = 'audio';
const Kind = { message: 'message', event: 'event', move: 'move' } as const;

type Entry =
  | { kind: typeof Kind.message; at: string; message: MessageView }
  | { kind: typeof Kind.event; at: string; event: ControlEvent }
  | { kind: typeof Kind.move; at: string; move: ChatRescheduleView };

type Sources = Pick<ConversationDetail, 'messages' | 'events' | 'reschedules'>;

function entriesOf({ messages, events, reschedules }: Sources): Entry[] {
  const all: Entry[] = [
    ...messages.map((message): Entry => ({ kind: Kind.message, at: message.at, message })),
    ...events.map((event): Entry => ({ kind: Kind.event, at: event.at, event })),
    ...reschedules.map((move): Entry => ({ kind: Kind.move, at: move.at, move })),
  ];
  return all.sort((a, b) => a.at.localeCompare(b.at));
}

function keyOf(entry: Entry): string {
  if (entry.kind === Kind.message) return entry.message.id;
  return entry.kind === Kind.move ? entry.move.id : `event-${entry.at}`;
}

function eventText({ to, reason }: ControlEvent): string {
  if (to === Control.ai) return Copy.gaveBack;
  if (reason === Reason.ownerEcho) return Copy.ownerEcho;
  if (reason === Reason.agentHandoff) return Copy.handoff;
  if (reason === Reason.safety) return Copy.safety;
  if (reason === Reason.system) return Copy.botLoop;
  if (reason === Reason.personal) return PersonalCopy.event;
  return Copy.tookOver;
}

interface EventLineProps {
  event: ControlEvent;
  conversationId: string;
  personal: boolean;
}

function EventLine({ event, conversationId, personal }: Readonly<EventLineProps>) {
  if (event.reason === Reason.looksPersonal)
    return personal ? null : <PersonalSuggestion conversationId={conversationId} />;
  return (
    <p className="justify-self-center rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
      {eventText(event)} às {shortTime(event.at)}
    </p>
  );
}

function EmptyTimeline() {
  return (
    <div className="mx-4 my-6 grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <MessageCircle className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-muted-foreground">{Copy.empty}</p>
    </div>
  );
}

type TimelineProps = Sources & { id: string; name: string; personal: boolean };

export function Timeline(props: Readonly<TimelineProps>) {
  const entries = entriesOf(props);
  const [target, setTarget] = useState<LearnTarget | null>(null);
  const learn = (messageId: string) => {
    setTarget({ conversationId: props.id, messageId });
  };
  if (entries.length === 0) return <EmptyTimeline />;
  return (
    <ol aria-label={Copy.messages} className="grid gap-3 px-4 py-5 lg:px-6">
      {/* initial={false}: the history shows at once, only messages that arrive slide in. */}
      <AnimatePresence initial={false}>
        {entries.map((entry) => (
          <RiseItem key={keyOf(entry)} className="grid">
            {entry.kind === Kind.message && <Bubble message={entry.message} onLearn={learn} />}
            {entry.kind === Kind.event && (
              <EventLine event={entry.event} conversationId={props.id} personal={props.personal} />
            )}
            {entry.kind === Kind.move && (
              <RescheduleNotice conversationId={props.id} name={props.name} item={entry.move} />
            )}
          </RiseItem>
        ))}
      </AnimatePresence>
      <LearnDialog
        target={target}
        onClose={() => {
          setTarget(null);
        }}
      />
    </ol>
  );
}

const END = 'justify-self-end';
const SIDE_ONLY: Record<Author, string> = {
  [Author.patient]: 'justify-self-start',
  [Author.assistant]: END,
  [Author.professional]: END,
  [Author.system]: 'justify-self-center',
};

const SIDE: Record<Author, string> = {
  [Author.patient]: 'justify-self-start bg-card shadow-card',
  [Author.assistant]: 'justify-self-end bg-jade-soft',
  [Author.professional]: 'justify-self-end bg-primary text-primary-foreground',
  [Author.system]: 'justify-self-center bg-muted text-muted-foreground',
};

function bodyOf({ type, text, media, redacted }: MessageView): string {
  if (redacted) return Copy.redacted;
  if (text) return text;
  if (media)
    return type === AUDIO && media.state === MediaState.stored ? Copy.audioNoTranscript : '';
  if (type === AUDIO) return Copy.audioNoTranscript;
  const label = TypePreview[type];
  return label ? Copy.mediaNote(label) : '';
}

const MUTED = 'text-muted-foreground';
const LABEL: Record<Author, string> = {
  [Author.patient]: MUTED,
  [Author.assistant]: 'text-jade-ink',
  [Author.professional]: 'opacity-80',
  [Author.system]: MUTED,
};

/** H-79: the professional's reply can become an answer; the assistant's can be marked wrong. */
const LEARN_LABEL: Partial<Record<Author, string>> = {
  [Author.professional]: LearnCopy.saveReply,
  [Author.assistant]: LearnCopy.wrong,
};

function learnLabel(message: MessageView): string | null {
  if (message.imported || message.redacted || !message.text) return null;
  return LEARN_LABEL[message.author] ?? null;
}

function Bubble({
  message,
  onLearn,
}: Readonly<{ message: MessageView; onLearn: (messageId: string) => void }>) {
  const label = learnLabel(message);
  return (
    <div className={cn('grid max-w-[85%] gap-1 lg:max-w-xl', SIDE_ONLY[message.author])}>
      <BubbleBody message={message} />
      {label && (
        <button
          type="button"
          className="min-h-11 justify-self-end rounded-lg px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => {
            onLearn(message.id);
          }}
        >
          {label}
        </button>
      )}
    </div>
  );
}

function BubbleBody({ message }: Readonly<{ message: MessageView }>) {
  return (
    <div className={cn('rounded-[20px] px-3.5 py-2.5', SIDE[message.author])}>
      <p className={cn('text-xs font-semibold', LABEL[message.author])}>
        {message.sentFromPhone ? Copy.fromPhone : AuthorCopy[message.author]}
        {message.imported && <span className="font-normal"> · {Copy.imported}</span>}
        {message.edited && <span className="font-normal"> · {Copy.edited}</span>}
        {message.deleted && <span className="font-normal"> · {Copy.deleted}</span>}
      </p>
      <MessageMedia message={message} />
      <p
        className={cn(
          'text-base break-words whitespace-pre-wrap',
          message.redacted && 'italic opacity-70',
        )}
      >
        {bodyOf(message)}
      </p>
      <time
        dateTime={message.at}
        className="mt-0.5 block text-right text-xs opacity-70 tabular-nums"
      >
        {shortTime(message.at)}
      </time>
    </div>
  );
}
