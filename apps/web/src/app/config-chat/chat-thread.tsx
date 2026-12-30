import {
  AuiIf,
  MessagePrimitive,
  ThreadPrimitive,
  type EmptyMessagePartProps,
  type TextMessagePartProps,
} from '@assistant-ui/react';
import { ArrowDown, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ScreenLink } from './config-chat-api';
import { ChangeCard, ScreenLinks } from './change-card';
import { ChatAnswers, ChatLists } from './chat-lists';
import { ChatComposer } from './chat-composer';
import { ChatTips } from './chat-guide';
import { TemplateMenu, TopicTiles } from './template-menu';
import { TemplateCopy } from './templates/template-copy';
import { DataPart, Role, type ChangeCardData } from './chat-model';
import { ConfigChatCopy as Copy } from './config-chat-copy';

const TOPICS_ID = 'config-chat-topics';
const TILES_ID = 'config-chat-tiles';
const COLUMN = 'mx-auto w-full max-w-3xl px-4';

/** H-276: assistant-ui's thread in the panel's look: a quiet column, the field always at hand. */
export function ChatThread({ topic }: Readonly<{ topic: string | undefined }>) {
  const [menu, setMenu] = useState<Menu>({ open: topic !== undefined, topic: topic ?? null });
  return (
    <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
      {/* The answer starts at the top, under the question: read down, never scroll back up. */}
      <ThreadPrimitive.Viewport
        turnAnchor="top"
        aria-label={Copy.threadLabel}
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        <div className={`${COLUMN} grid flex-1 content-start gap-6 pt-6 pb-8`}>
          <ThreadPrimitive.Messages>
            {({ message }) => (message.role === Role.user ? <UserMessage /> : <AssistantMessage />)}
          </ThreadPrimitive.Messages>
          {!menu.open && (
            <Suggestions
              onTopic={(picked) => {
                setMenu({ open: true, topic: picked });
              }}
            />
          )}
        </div>
      </ThreadPrimitive.Viewport>
      <div className={`${COLUMN} relative grid gap-2 pb-3`}>
        {!menu.open && <ToEnd />}
        <FieldOrMenu menu={menu} onChange={setMenu} />
        <p className="text-center text-xs text-muted-foreground">{Copy.footer}</p>
      </div>
    </ThreadPrimitive.Root>
  );
}

function ToEnd() {
  return (
    <ThreadPrimitive.ScrollToBottom asChild>
      <Button
        variant="outline"
        size="icon"
        aria-label={Copy.toEnd}
        className="absolute -top-14 left-1/2 -translate-x-1/2 bg-background disabled:invisible"
      >
        <ArrowDown aria-hidden="true" />
      </Button>
    </ThreadPrimitive.ScrollToBottom>
  );
}

interface Menu {
  open: boolean;
  /** The subject it opens at; null shows them all. */
  topic: string | null;
}

/** The field, or in its place the menu of what the chat does (H-291). */
function FieldOrMenu({ menu, onChange }: Readonly<{ menu: Menu; onChange: (menu: Menu) => void }>) {
  if (!menu.open)
    return (
      <ChatComposer
        topics={{
          id: TOPICS_ID,
          open: false,
          toggle: () => {
            onChange({ open: true, topic: null });
          },
        }}
      />
    );
  return (
    <TemplateMenu
      key={menu.topic}
      id={TOPICS_ID}
      start={menu.topic}
      onClose={() => {
        onChange({ open: false, topic: null });
      }}
    />
  );
}

/** Only while the owner has said nothing. */
function Suggestions({ onTopic }: Readonly<{ onTopic: (topic: string) => void }>) {
  return (
    <AuiIf condition={({ thread }) => thread.messages.length <= 1 && !thread.isRunning}>
      <ChatTips />
      <section aria-labelledby={TILES_ID} className="grid gap-2 md:pl-13">
        <h2 id={TILES_ID} className="text-sm font-semibold text-muted-foreground">
          {TemplateCopy.title}
        </h2>
        <TopicTiles onPick={onTopic} />
      </section>
    </AuiIf>
  );
}

function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex justify-end">
      <div className="max-w-[85%] rounded-xl bg-primary px-4 py-2.5 text-primary-foreground">
        <MessagePrimitive.Parts components={{ Text: PlainText }} />
      </div>
    </MessagePrimitive.Root>
  );
}

const PARTS = {
  Text: PlainText,
  Empty: Thinking,
  data: {
    by_name: {
      [DataPart.changes]: ChangesPart,
      [DataPart.links]: LinksPart,
      [DataPart.lists]: ChatLists,
      [DataPart.answers]: ChatAnswers,
    },
  },
};

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="flex gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink max-md:hidden">
        <Sparkles className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid min-w-0 flex-1 gap-3 md:pt-2">
        <MessagePrimitive.Parts components={PARTS} />
      </div>
    </MessagePrimitive.Root>
  );
}

function PlainText({ text }: Readonly<TextMessagePartProps>) {
  return <p className="text-base text-pretty break-words whitespace-pre-wrap">{text}</p>;
}

const RUNNING: EmptyMessagePartProps['status']['type'] = 'running';

function Thinking({ status }: Readonly<EmptyMessagePartProps>) {
  if (status.type !== RUNNING) return null;
  return (
    <p role="status" className="animate-pulse text-muted-foreground motion-reduce:animate-none">
      {Copy.thinking}
    </p>
  );
}

function ChangesPart({ data }: Readonly<{ data: ChangeCardData }>) {
  return <ChangeCard data={data} />;
}

function LinksPart({ data }: Readonly<{ data: ScreenLink[] }>) {
  return <ScreenLinks data={data} />;
}
