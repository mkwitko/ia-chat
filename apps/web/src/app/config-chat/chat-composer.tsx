import { AuiIf, ComposerPrimitive } from '@assistant-ui/react';
import { ArrowUp, Lightbulb, Mic, Square } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FIELD_ID } from './chat-field';
import { ConfigChatCopy as Copy } from './config-chat-copy';
import { dictation } from './dictation';

const MAX_LENGTH = 1_000; // same limit as the API

interface TopicsToggle {
  id: string;
  open: boolean;
  toggle: () => void;
}

/** One rounded field with the microphone and the send button inside, as people know from ChatGPT. */
export function ChatComposer({ topics }: Readonly<{ topics: TopicsToggle }>) {
  return (
    <ComposerPrimitive.Root className="grid gap-1 rounded-3xl border border-line-strong bg-card p-2 shadow-card focus-within:border-ring">
      <AuiIf condition={({ composer }) => composer.dictation == null}>
        <ComposerPrimitive.Input
          id={FIELD_ID}
          aria-label={Copy.inputLabel}
          placeholder={Copy.placeholder}
          maxLength={MAX_LENGTH}
          minRows={1}
          maxRows={6}
          className="w-full resize-none bg-transparent px-3 pt-2 text-base outline-none placeholder:text-muted-foreground"
        />
        <div className="flex justify-end gap-2">
          <TopicsButton {...topics} />
          {dictation && (
            <ComposerPrimitive.Dictate asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={Copy.speak}>
                <Mic aria-hidden="true" />
              </Button>
            </ComposerPrimitive.Dictate>
          )}
          <SendOrStop />
        </div>
      </AuiIf>
      <AuiIf condition={({ composer }) => composer.dictation != null}>
        <Listening />
      </AuiIf>
    </ComposerPrimitive.Root>
  );
}

function TopicsButton({ id, open, toggle }: Readonly<TopicsToggle>) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="mr-auto px-3 text-sm"
      aria-expanded={open}
      aria-controls={id}
      onClick={toggle}
    >
      <Lightbulb aria-hidden="true" />
      {Copy.topics}
    </Button>
  );
}

function SendOrStop() {
  return (
    <>
      <AuiIf condition={({ thread }) => !thread.isRunning}>
        <ComposerPrimitive.Send asChild>
          <Button size="icon" aria-label={Copy.send}>
            <ArrowUp aria-hidden="true" />
          </Button>
        </ComposerPrimitive.Send>
      </AuiIf>
      <AuiIf condition={({ thread }) => thread.isRunning}>
        <ComposerPrimitive.Cancel asChild>
          <Button size="icon" aria-label={Copy.stop}>
            <Square className="fill-current" aria-hidden="true" />
          </Button>
        </ComposerPrimitive.Cancel>
      </AuiIf>
    </>
  );
}

/** Mounted for one recording: after the tap the audio is being written down. */
function Listening() {
  const [writing, setWriting] = useState(false);
  return (
    <div className="flex min-h-14 items-center gap-3 pl-3">
      <span
        className="size-3 shrink-0 animate-pulse rounded-full bg-danger motion-reduce:animate-none"
        aria-hidden="true"
      />
      <p role="status" className="min-w-0 flex-1 text-muted-foreground">
        {writing ? Copy.writing : Copy.listening}
      </p>
      <ComposerPrimitive.StopDictation
        asChild
        onClick={() => {
          setWriting(true);
        }}
      >
        <Button type="button" size="icon" pending={writing} aria-label={Copy.stopSpeaking}>
          <Square className="fill-current" aria-hidden="true" />
        </Button>
      </ComposerPrimitive.StopDictation>
    </div>
  );
}
