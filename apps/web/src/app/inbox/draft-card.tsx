import { FilePen } from 'lucide-react';
import { useState } from 'react';
import { notifyError } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { confirmThen, questionOf } from '@/components/ui/confirm-dialog';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';
import { DraftAction, useDecideDraft, type PendingDraft } from './inbox-api';
import { DraftCopy as Copy } from './inbox-copy';
import { ensureOnline } from './online';
import { sendFailureText } from './send-failure-text';

const CONFLICT = 409;
/** The API's codes for a 409 on a draft: stale, or the proposed action failed (H-84). */
const STALE_DRAFT = 'stale_draft';
const SLOT_TAKEN = 'slot_taken';
/** H-111: the action was done, the draft went stale, nothing was sent. */
const ACTION_NOT_SENT = 'action_not_sent';
const EDIT_FIELD = 'draft-edit';
const TITLE_ID = 'draft-title';
const Mode = { view: 'view', edit: 'edit' } as const;
type Mode = (typeof Mode)[keyof typeof Mode];

type Run = (action: DraftAction, text?: string) => void;
interface Buttons {
  busy: boolean;
  run: Run;
  go: (mode: Mode) => () => void;
}

/** DESIGN.md: draft card as a neutral surface (no third accent), three one-tap actions (RF-13). */
export function DraftCard({
  conversationId,
  draft,
}: Readonly<{ conversationId: string; draft: PendingDraft }>) {
  const decide = useDecideDraft(conversationId);
  const [mode, setMode] = useState<Mode>(Mode.view);
  // Local state: the edit survives new messages arriving (spec 10, "Tempo real").
  const [text, setText] = useState(draft.text);
  const run = runner(decide, draft.turnId);
  const buttons: Buttons = {
    busy: decide.isPending,
    run,
    go: (next) => () => {
      setMode(next);
    },
  };
  return (
    <section
      aria-labelledby={TITLE_ID}
      className="mx-3 mb-2 grid gap-2 rounded-xl border bg-muted p-3"
    >
      <h2 id={TITLE_ID} className="flex items-center gap-2 text-sm font-semibold">
        <FilePen className="size-4" aria-hidden="true" />
        {Copy.title}
      </h2>
      {mode === Mode.edit ? (
        <EditField value={text} onChange={setText} />
      ) : (
        <p className="text-base whitespace-pre-wrap">{draft.text}</p>
      )}
      <ProposalLine action={draft.action} />
      <p className="text-sm text-muted-foreground">{Copy.hint}</p>
      {/* Phone: "Enviar" across the top, the other actions side by side below it (never one alone). */}
      <div className="grid grid-cols-2 gap-2 *:first:col-span-2 sm:flex sm:flex-wrap">
        {mode === Mode.view && <ViewButtons {...buttons} />}
        {mode === Mode.edit && <EditButtons {...buttons} text={text.trim()} />}
      </div>
    </section>
  );
}

/** H-84: what approving also does (book, move...), said before the professional taps. */
function ProposalLine({ action }: Readonly<{ action: string | null }>) {
  if (!action) return null;
  return (
    <p className="text-sm font-medium">
      {Copy.onApprove} {action}
    </p>
  );
}

function EditField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) {
  return (
    <>
      <label htmlFor={EDIT_FIELD} className="sr-only">
        {Copy.editLabel}
      </label>
      <textarea
        id={EDIT_FIELD}
        value={value}
        rows={4}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="w-full rounded-lg border border-input bg-card p-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring"
      />
    </>
  );
}

function ViewButtons({ busy, run, go }: Readonly<Buttons>) {
  return (
    <>
      <Button
        disabled={busy}
        onClick={() => {
          run(DraftAction.approve);
        }}
      >
        {Copy.send}
      </Button>
      <Button variant="outline" onClick={go(Mode.edit)}>
        {Copy.edit}
      </Button>
      <Button
        variant="outline"
        className="text-danger"
        disabled={busy}
        onClick={() => {
          confirmThen(
            { ...questionOf(Copy.confirmDiscard), confirm: Copy.confirmYes, destructive: true },
            () => {
              run(DraftAction.discard);
            },
          );
        }}
      >
        {Copy.discard}
      </Button>
    </>
  );
}

function EditButtons({ busy, run, go, text }: Readonly<Buttons & { text: string }>) {
  return (
    <>
      <Button
        disabled={busy || !text}
        onClick={() => {
          run(DraftAction.edit, text);
        }}
      >
        {Copy.sendEdited}
      </Button>
      <Button variant="outline" onClick={go(Mode.view)}>
        {Copy.cancelEdit}
      </Button>
    </>
  );
}

function failureText(error: Error): string {
  if (!(error instanceof ApiError) || error.status !== CONFLICT)
    return sendFailureText(error, Copy.failed);
  if (error.code === STALE_DRAFT) return Copy.stale;
  if (error.code === ACTION_NOT_SENT) return Copy.actionNotSent;
  return error.code === SLOT_TAKEN ? Copy.slotTaken : Copy.actionFailed;
}

/** Offline actions are refused, not queued (spec 10); a stale draft (409) says so. */
function runner(decide: ReturnType<typeof useDecideDraft>, turnId: string): Run {
  return (action, edited) => {
    if (!ensureOnline()) return;
    const body = edited === undefined ? {} : { text: edited };
    decide.mutate(
      { action, turnId, ...body },
      {
        onSuccess: () => toast.success(action === DraftAction.discard ? Copy.discarded : Copy.sent),
        onError: (error) => notifyError(failureText(error)),
      },
    );
  };
}
