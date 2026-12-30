import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MessagePreview } from '../account-settings/notice-card';
import { notifySaveError } from '../setup/feedback';
import { AutoMessageCopy } from './auto-message-copy';
import { AutomationCopy } from './automation-copy';
import { useCancelTemplate, useSubmitTemplate, type TemplateMessage } from './template-api';
import { TemplateCopy } from './template-copy';
import { reportFailure, sentLine, TemplateEditor } from './template-editor';
import {
  canCancel,
  canReset,
  chipsOf,
  ChipTone,
  hasApproved,
  previewOf,
  templatePreview,
} from './template-model';

const PageCopy = AutomationCopy.page;
const LABELS: Record<string, string> = AutoMessageCopy.labels;
const TONE_CLASS: Record<ChipTone, string> = {
  [ChipTone.good]: 'bg-jade-soft text-foreground',
  [ChipTone.waiting]: 'bg-muted text-foreground',
  [ChipTone.bad]: 'bg-destructive/10 text-destructive',
};

interface PanelProps {
  message: TemplateMessage;
  examples: Record<string, string>;
}

/** H-214: the template that goes out after the 24 h window, with its approval and editing. */
export function After24hPanel({ message, examples }: Readonly<PanelProps>) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <Chips message={message} />
      {editing ? (
        <TemplateEditor
          message={message}
          examples={examples}
          onClose={() => {
            setEditing(false);
          }}
        />
      ) : (
        <>
          {/* The line the system adds is part of what the client reads (H-293). */}
          <MessagePreview label={PageCopy.example} text={templatePreview(message, examples)} />
          <Attempt message={message} examples={examples} />
          <Actions
            message={message}
            onEdit={() => {
              setEditing(true);
            }}
          />
        </>
      )}
    </>
  );
}

/** The newer text, waiting for WhatsApp or refused by it. */
function Attempt({ message, examples }: Readonly<PanelProps>) {
  const { attempt, systemLine } = message;
  if (!attempt) return null;
  return (
    <MessagePreview
      label={TemplateCopy.newer}
      text={previewOf({ text: attempt.text, systemLine, examples })}
    />
  );
}

function Chips({ message }: Readonly<{ message: TemplateMessage }>) {
  return (
    <div className="grid gap-1">
      <ul className="flex flex-wrap gap-2">
        {chipsOf(message).map((chip) => (
          <li
            key={chip.label}
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE_CLASS[chip.tone]}`}
          >
            {chip.label}
          </li>
        ))}
      </ul>
      {message.attempt && hasApproved(message) && (
        <p className="text-sm text-muted-foreground">{TemplateCopy.keepsSending}</p>
      )}
    </div>
  );
}

function Actions({ message, onEdit }: Readonly<{ message: TemplateMessage; onEdit: () => void }>) {
  const label = LABELS[message.kind] ?? message.kind;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        aria-label={TemplateCopy.editOf(label)}
        onClick={onEdit}
      >
        {TemplateCopy.edit}
      </Button>
      {canCancel(message) && <CancelButton kind={message.kind} />}
      {canReset(message) && <ResetButton kind={message.kind} />}
    </div>
  );
}

function CancelButton({ kind }: Readonly<{ kind: string }>) {
  const cancel = useCancelTemplate();
  return (
    <Button
      type="button"
      variant="outline"
      pending={cancel.isPending}
      onClick={() => {
        cancel.mutate(kind, {
          onSuccess: () => toast.success(TemplateCopy.cancelled),
          onError: notifySaveError,
        });
      }}
    >
      {TemplateCopy.cancel}
    </Button>
  );
}

/** "Voltar ao padrão": the default text goes to Meta as a new version, like any other edit. */
function ResetButton({ kind }: Readonly<{ kind: string }>) {
  const submit = useSubmitTemplate();
  return (
    <Button
      type="button"
      variant="outline"
      pending={submit.isPending}
      onClick={() => {
        submit.mutate(
          { kind, text: null },
          { onSuccess: (view) => toast.success(sentLine(view, kind)), onError: reportFailure },
        );
      }}
    >
      {TemplateCopy.reset}
    </Button>
  );
}
