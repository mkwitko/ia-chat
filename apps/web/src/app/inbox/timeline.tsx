import { MessageCircle } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { RevealItem } from '@/components/ui/reveal';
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
import { MessageMedia } from './message-media';
import { AuthorCopy, ConversationCopy as Copy, TypePreview } from './inbox-copy';

// Spec 10, "Conversa": authorship by label and position, never by color alone (RN-55).

const Reason = {
  ownerEcho: 'owner_echo',
  agentHandoff: 'agent_handoff',
  safety: 'safety',
} as const;
const AUDIO = 'audio';
const Kind = { message: 'message', event: 'event' } as const;

type Entry =
  | { kind: typeof Kind.message; at: string; message: MessageView }
  | { kind: typeof Kind.event; at: string; event: ControlEvent };

function entriesOf({ messages, events }: Pick<ConversationDetail, 'messages' | 'events'>): Entry[] {
  const all: Entry[] = [
    ...messages.map((message): Entry => ({ kind: Kind.message, at: message.at, message })),
    ...events.map((event): Entry => ({ kind: Kind.event, at: event.at, event })),
  ];
  return all.sort((a, b) => a.at.localeCompare(b.at));
}

function eventText({ to, reason }: ControlEvent): string {
  if (to === Control.ai) return Copy.gaveBack;
  if (reason === Reason.ownerEcho) return Copy.ownerEcho;
  if (reason === Reason.agentHandoff) return Copy.handoff;
  if (reason === Reason.safety) return Copy.safety;
  return Copy.tookOver;
}

export function Timeline(props: Readonly<Pick<ConversationDetail, 'messages' | 'events'>>) {
  const entries = entriesOf(props);
  if (entries.length === 0)
    return (
      <div className="mx-4 my-6 grid justify-items-center gap-3 rounded-2xl bg-card p-5 text-center shadow-card">
        <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
          <MessageCircle className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="text-muted-foreground">{Copy.empty}</p>
      </div>
    );
  return (
    <ol aria-label={Copy.messages} className="grid gap-3 px-4 py-5 lg:px-6">
      {/* initial={false}: the history shows at once, only messages that arrive slide in. */}
      <AnimatePresence initial={false}>
        {entries.map((entry) => (
          <RevealItem
            key={entry.kind === Kind.message ? entry.message.id : `event-${entry.at}`}
            className="grid"
          >
            {entry.kind === Kind.message ? (
              <Bubble message={entry.message} />
            ) : (
              <p className="justify-self-center rounded-full bg-muted px-3 py-1 text-center text-xs text-muted-foreground">
                {eventText(entry.event)} às {shortTime(entry.at)}
              </p>
            )}
          </RevealItem>
        ))}
      </AnimatePresence>
    </ol>
  );
}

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

function Bubble({ message }: Readonly<{ message: MessageView }>) {
  return (
    <div
      className={cn('max-w-[85%] rounded-[20px] px-3.5 py-2.5 lg:max-w-xl', SIDE[message.author])}
    >
      <p className={cn('text-xs font-semibold', LABEL[message.author])}>
        {message.sentFromPhone ? Copy.fromPhone : AuthorCopy[message.author]}
        {message.imported && <span className="font-normal"> · {Copy.imported}</span>}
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
