import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { MessagePreview } from '../account-settings/notice-card';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { notifySaveError } from '../setup/feedback';
import { AutoMessageCopy as Copy } from './auto-message-copy';
import { useAutoMessages } from './auto-messages-api';
import { GrowthCopy } from './growth-copy';
import {
  useCancelTemplate,
  useMessageTemplates,
  useSubmitTemplate,
  type TemplateMessage,
  type TemplatesView,
} from './template-api';
import { TemplateCopy } from './template-copy';
import { TemplateEditor } from './template-editor';
import {
  canCancel,
  canReset,
  chipsOf,
  ChipTone,
  hasApproved,
  REACTIVATION,
} from './template-model';

const LABELS: Record<string, string> = Copy.labels;
const WHEN: Record<string, string> = Copy.after24.when;
const TONE_CLASS: Record<ChipTone, string> = {
  [ChipTone.good]: 'bg-jade-soft text-foreground',
  [ChipTone.waiting]: 'bg-muted text-foreground',
  [ChipTone.bad]: 'bg-destructive/10 text-destructive',
};

/** H-212/H-214: the templates that go out after the 24 h window, with their approval and editing. */
export function After24hScreen() {
  const query = useAutoMessages();
  const templates = useMessageTemplates();
  return (
    <EditorScreen
      title={Copy.after24.title}
      intro={Copy.after24.intro}
      back={{ to: Route.growth, label: Copy.editor.back }}
      bare
    >
      {(query.isPending || templates.isPending) && <CardSkeleton />}
      {(query.isError || templates.isError) && (
        <LoadError
          message={GrowthCopy.loadFailed}
          onRetry={() => {
            void query.refetch();
            void templates.refetch();
          }}
        />
      )}
      {query.data && templates.data && !templates.data.available && (
        <p className="rounded-2xl bg-card p-5 text-sm shadow-card">{TemplateCopy.noTemplates}</p>
      )}
      {query.data && templates.data?.available && (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {query.data.messages
            .filter((message) => message.commonKind === null)
            .map((message) => (
              <Template key={message.kind} message={message} templates={templates.data} />
            ))}
          <Template message={REACTIVATION_ITEM} templates={templates.data} />
        </ul>
      )}
    </EditorScreen>
  );
}

/** H-290: it has no text inside the 24 h, so it is not among the automatic messages. */
const REACTIVATION_ITEM = { kind: REACTIVATION, buttons: null };

function Template({
  message,
  templates,
}: Readonly<{ message: Pick<TemplateMessage, 'kind' | 'buttons'>; templates: TemplatesView }>) {
  const editable = templates.messages.find((item) => item.kind === message.kind);
  return (
    <li className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card">
      <h3 className="text-sm font-semibold">{LABELS[message.kind]}</h3>
      <p className="text-sm text-muted-foreground">{WHEN[message.kind]}</p>
      {editable ? (
        <Editable message={editable} buttons={message.buttons} examples={templates.examples} />
      ) : null}
    </li>
  );
}

interface EditableProps {
  message: TemplateMessage;
  buttons: string[] | null;
  examples: Record<string, string>;
}

function Editable({ message, buttons, examples }: Readonly<EditableProps>) {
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
          <MessagePreview label={Copy.after24.example} text={message.currentText} />
          {message.attempt && (
            <MessagePreview label={TemplateCopy.chip.pending} text={message.attempt.text} />
          )}
          {buttons && (
            <p className="text-sm text-muted-foreground">{Copy.after24.buttonsNote(buttons)}</p>
          )}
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
          { onSuccess: () => toast.success(TemplateCopy.sent), onError: notifySaveError },
        );
      }}
    >
      {TemplateCopy.reset}
    </Button>
  );
}
