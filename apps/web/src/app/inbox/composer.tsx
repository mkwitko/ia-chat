import { PenLine, SendHorizontal } from 'lucide-react';
import { useState } from 'react';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { useSendMessage } from './inbox-api';
import { ConversationCopy as Copy } from './inbox-copy';
import { ensureOnline } from './online';
import { sendFailureText } from './send-failure-text';

const FIELD = 'composer';
const MAX_LENGTH = 4096; // same limit as the API

/** Spec 10: reply from the panel; sending also takes the conversation over. */
export function Composer({
  conversationId,
  hasDraft,
}: Readonly<{ conversationId: string; hasDraft: boolean }>) {
  const send = useSendMessage(conversationId);
  // Local state: a typed reply survives new messages arriving (spec 10, "Tempo real").
  const [text, setText] = useState('');
  const submit = () => {
    const value = text.trim();
    if (!value || !ensureOnline()) return;
    send.mutate(value, {
      onSuccess: () => {
        setText('');
      },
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
        <ReplyField value={text} onChange={setText} />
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

/** With a draft waiting its "Enviar" is the one path; the own reply is a secondary button until asked for. */
export function ReplySlot({
  conversationId,
  hasDraft,
}: Readonly<{ conversationId: string; hasDraft: boolean }>) {
  const [open, setOpen] = useState(false);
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
  return <Composer conversationId={conversationId} hasDraft={hasDraft} />;
}
