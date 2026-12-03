import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import {
  LearnKind,
  SaveAs,
  useLearnDraft,
  useSaveLearning,
  type FailureKind,
  type LearnDraft,
  type LearnSave,
  type LearnTarget,
} from './learn-api';
import { LearnCopy as Copy } from './learn-copy';
import { Field, ReasonField } from './learn-fields';

// H-79 (spec 10, "Conversa"): the professional reviews the anonymized draft and decides what it
// becomes. Nothing is saved before a button here; closing the dialog drops it.

const UNPROCESSABLE = 422;
const CONFLICT = 409;
const EMPTY = '';

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === UNPROCESSABLE) return Copy.health;
  if (error instanceof ApiError && error.status === CONFLICT) return Copy.toneFull;
  return Copy.failed;
}

const SAVED: Record<SaveAs, string> = {
  [SaveAs.knowledge]: Copy.savedKnowledge,
  [SaveAs.tone]: Copy.savedTone,
  [SaveAs.none]: Copy.savedRating,
};

export function LearnDialog({
  target,
  onClose,
}: Readonly<{ target: LearnTarget | null; onClose: () => void }>) {
  const draft = useLearnDraft(target);
  return (
    <Dialog.Root
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fade-in fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" />
        <Dialog.Content className="sheet-in fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-2xl border bg-popover p-6 text-popover-foreground shadow-card">
          {draft.data && target ? (
            <LearnForm key={target.messageId} target={target} draft={draft.data} onDone={onClose} />
          ) : (
            <Dialog.Title className="text-lg">
              {draft.isError ? Copy.loadFailed : Copy.loading}
            </Dialog.Title>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface FormProps {
  target: LearnTarget;
  draft: LearnDraft;
  onDone: () => void;
}

function useSubmit(target: LearnTarget, onDone: () => void) {
  const save = useSaveLearning(target);
  const submit = (body: LearnSave) => {
    save.mutate(body, {
      onSuccess: () => {
        toast.success(SAVED[body.saveAs]);
        onDone();
      },
      onError: (error) => {
        toast.error(errorText(error));
      },
    });
  };
  return { submit, busy: save.isPending };
}

function LearnForm({ target, draft, onDone }: Readonly<FormProps>) {
  const rating = draft.kind === LearnKind.rating;
  const [question, setQuestion] = useState(draft.question);
  const [answer, setAnswer] = useState(draft.answer);
  const [reason, setReason] = useState<FailureKind | null>(null);
  const { submit, busy } = useSubmit(target, onDone);
  const ready = !rating || reason !== null;
  const hasAnswer = ready && answer.trim().length > 0;
  return (
    <>
      <Dialog.Title className="text-lg">{rating ? Copy.wrong : Copy.saveReply}</Dialog.Title>
      <Dialog.Description className="text-pretty text-muted-foreground">
        {rating ? Copy.wrongBody : Copy.replyBody}
      </Dialog.Description>
      {draft.healthRemoved && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">{Copy.healthRemoved}</p>
      )}
      {rating && <ReasonField value={reason} onChange={setReason} />}
      <Field id="learn-question" label={Copy.question} value={question} onChange={setQuestion} />
      <Field
        id="learn-answer"
        label={rating ? Copy.rightAnswer : Copy.answer}
        value={answer}
        onChange={setAnswer}
      />
      <Actions
        flags={{ rating, busy, ready, hasAnswer, canTeach: hasAnswer && question.trim() !== EMPTY }}
        onSave={(saveAs) => {
          submit({ question, answer, saveAs, ...(reason ? { reason } : {}) });
        }}
      />
    </>
  );
}

interface ActionFlags {
  rating: boolean;
  busy: boolean;
  ready: boolean;
  hasAnswer: boolean;
  canTeach: boolean;
}

function Actions({
  flags,
  onSave,
}: Readonly<{ flags: ActionFlags; onSave: (saveAs: SaveAs) => void }>) {
  const { rating, busy, ready, hasAnswer, canTeach } = flags;
  const button = (saveAs: SaveAs, label: string, enabled: boolean) => (
    <Button
      variant={saveAs === SaveAs.knowledge ? 'default' : 'outline'}
      disabled={busy || !enabled}
      onClick={() => {
        onSave(saveAs);
      }}
    >
      {label}
    </Button>
  );
  return (
    <div className="grid gap-2 sm:flex sm:flex-wrap sm:justify-end">
      <Dialog.Close asChild>
        <Button variant="ghost">{Copy.cancel}</Button>
      </Dialog.Close>
      {button(SaveAs.tone, Copy.asTone, hasAnswer)}
      {rating && button(SaveAs.none, Copy.onlyTell, ready)}
      {button(SaveAs.knowledge, rating ? Copy.teach : Copy.saveKnowledge, canTeach)}
    </div>
  );
}
