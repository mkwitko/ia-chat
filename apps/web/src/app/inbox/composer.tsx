import { PenLine, SendHorizontal } from 'lucide-react';
import { useState } from 'react';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { useSendMessage } from './inbox-api';
import { ConversationCopy as Copy } from './inbox-copy';
import { ensureOnline } from './online';
import { sendFailureText } from './send-failure-text';
import { unsentText } from './unsent-text';

const FIELD = 'composer';
const MAX_LENGTH = 4096; // same limit as the API

interface ComposerProps {
  conversationId: string;
  hasDraft: boolean;
  text: string;
  onText: (text: string) => void;
  onSent: () => void;
}

/** Spec 10: reply from the panel; sending also takes the conversation over. */
function Composer(props: Readonly<ComposerProps>) {
  const { conversationId, hasDraft, text, onText, onSent } = props;
  const send = useSendMessage(conversationId);
  const submit = () => {
    const value = text.trim();
    if (!value || !ensureOnline()) return;
    send.mutate(value, {
      onSuccess: onSent,
      onError: (error) => notifyError(sendFailureText(error, Copy.sendFailed)),
    });
  };
  return (
    <form
      className="grid gap-1 border-t bg-card px-3 pt-2 pb-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={FIELD} className="sr-only">
        {Copy.composerLabel}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <ReplyField value={text} onChange={onText} />
        <SendButton hasDraft={hasDraft} pending={send.isPending} empty={!text.trim()} />
      </div>
      <p className="text-xs text-muted-foreground">
        {hasDraft ? Copy.replyMyWayHint : Copy.composerHint}
      </p>
    </form>
  );
}

/** With a draft waiting, its "Enviar" is the one primary; this one is the quiet alternative. */
function SendButton({
  hasDraft,
  pending,
  empty,
}: Readonly<{ hasDraft: boolean; pending: boolean; empty: boolean }>) {
  const idle = hasDraft ? Copy.sendMineAndTakeOver : Copy.send;
  return (
    <Button
      type="submit"
      variant={hasDraft ? 'outline' : 'default'}
      pending={pending}
      disabled={empty}
      className="max-sm:w-full"
    >
      <SendHorizontal aria-hidden="true" />
      {idle}
    </Button>
  );
}

function ReplyField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) {
  return (
    <textarea
      id={FIELD}
      value={value}
      rows={2}
      maxLength={MAX_LENGTH}
      placeholder={Copy.composerPlaceholder}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      className="max-h-40 min-h-11 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
    />
  );
}

/**
 * With a draft waiting its "Enviar" is the one path; the own reply is a secondary button until
 * asked for. The typed reply lives here, per conversation: a draft arriving, a new message or a
 * visit to another conversation never loses it nor carries it over (spec 10, "Tempo real").
 * Mounted once per conversation (`key`).
 */
export function ReplySlot({
  conversationId,
  hasDraft,
}: Readonly<{ conversationId: string; hasDraft: boolean }>) {
  const [text, setText] = useState(() => unsentText.of(conversationId));
  const [open, setOpen] = useState(text.length > 0);
  const onText = (value: string) => {
    unsentText.keep(conversationId, value);
    setText(value);
    setOpen(true);
  };
  const onSent = () => {
    setText('');
    setOpen(false);
  };
  if (hasDraft && !open) {
    return (
      <div className="border-t bg-card px-3 py-2">
        <Button
          variant="outline"
          className="max-sm:w-full"
          onClick={() => {
            setOpen(true);
          }}
        >
          <PenLine aria-hidden="true" />
          {Copy.replyMyWay}
        </Button>
      </div>
    );
  }
  return <Composer {...{ conversationId, hasDraft, text, onText, onSent }} />;
}
