import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { CardSkeleton } from '@/components/ui/skeleton';
import { MessagePreview } from '../account-settings/notice-card';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { feedback, notifySaveError } from '../setup/feedback';
import { AreaField } from '../setup/fields';
import { AutoMessageCopy as Copy, MAX_AUTO_TEXT } from './auto-message-copy';
import { messagePage } from './auto-card-text';
import { messageOf, previewOf, withPlaceholder } from './auto-message-model';
import {
  useAutoMessages,
  useSaveAutoMessage,
  type AutoMessageView,
  type AutoMessagesView,
} from './auto-messages-api';
import { GrowthCopy } from './growth-copy';

const UNPROCESSABLE = 422;
const LABELS: Record<string, string> = Copy.labels;
const PLACEHOLDER_LABELS: Record<string, string> = Copy.placeholderLabels;
const SAVE_FEEDBACK = { onSuccess: feedback.onSuccess, onError: onSaveError };
const INVALID: Record<string, string> = Copy.editor.invalid;

/** H-212: the text of one automatic message, with chips, live preview and "Voltar ao texto padrão". */
export function AutoTextScreen({ kind }: Readonly<{ kind: string }>) {
  const query = useAutoMessages();
  const message = query.data && messageOf(query.data, kind);
  return (
    <EditorScreen
      title={LABELS[kind] ?? kind}
      back={{
        to: messagePage(message?.commonKind ?? kind),
        label: Copy.editor.back,
      }}
      bare
    >
      {query.isPending && <CardSkeleton />}
      {query.isError && (
        <LoadError message={GrowthCopy.loadFailed} onRetry={() => void query.refetch()} />
      )}
      {query.data && message && (
        // Keyed: the text for existing clients opens over the common one on the same route.
        <Editor key={message.kind} message={message} view={query.data} />
      )}
    </EditorScreen>
  );
}

interface EditorProps {
  message: AutoMessageView;
  view: AutoMessagesView;
}

function Editor({ message, view }: Readonly<EditorProps>) {
  const save = useSaveAutoMessage();
  const [text, setText] = useState(message.custom ?? message.defaultText);
  const { kind, commonKind } = message;
  return (
    <form
      className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-6"
      aria-label={LABELS[kind]}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ kind, text: text.trim() }, SAVE_FEEDBACK);
      }}
    >
      {commonKind && <Note text={Copy.editor.returning.who} />}
      <AreaField
        id="auto-text"
        label={Copy.editor.label}
        hint={Copy.editor.hint}
        value={text}
        onChange={setText}
        maxLength={MAX_AUTO_TEXT}
        rows={8}
      />
      <Chips
        names={message.placeholders}
        onPick={(name) => {
          setText((now) => withPlaceholder(now, name));
        }}
      />
      <MessagePreview
        label={Copy.editor.preview}
        text={previewOf(message, { text, examples: view.examples })}
      />
      <Buttons message={message} />
      {commonKind && <Note text={Copy.editor.returning.outside} />}
      <Actions message={message} text={text} save={save} onReset={setText} />
    </form>
  );
}

/** A 422 says what is wrong with the text; anything else is the usual save failure. */
function onSaveError(error: Error) {
  const problem =
    error instanceof ApiError && error.status === UNPROCESSABLE ? error.reason : undefined;
  if (problem && INVALID[problem]) notifyError(INVALID[problem]);
  else notifySaveError(error);
}

const Note = ({ text }: Readonly<{ text: string }>) => (
  <p className="text-sm text-muted-foreground">{text}</p>
);

function Buttons({ message }: Readonly<{ message: AutoMessageView }>) {
  const lines = [
    message.buttons && Copy.buttons(message.buttons),
    message.answerLine && !message.buttons && Copy.editor.systemLines,
    message.asksToConfirm && !message.buttons && Copy.editor.confirmLine,
  ];
  const note = lines.filter(Boolean).join(' ');
  return note ? <Note text={note} /> : null;
}

function Chips({
  names,
  onPick,
}: Readonly<{ names: readonly string[]; onPick: (name: string) => void }>) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{Copy.editor.chips}</p>
      <ul className="flex flex-wrap gap-2">
        {names.map((name) => (
          <li key={name}>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => {
                onPick(name);
              }}
            >
              {PLACEHOLDER_LABELS[name] ?? name}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{Copy.editor.chipHelp}</p>
    </div>
  );
}

interface ActionsProps {
  message: AutoMessageView;
  text: string;
  save: ReturnType<typeof useSaveAutoMessage>;
  onReset: (text: string) => void;
}

function Actions({ message, text, save, onReset }: Readonly<ActionsProps>) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="submit" pending={save.isPending} disabled={!text.trim()}>
        {Copy.editor.save}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={message.custom === null && text === message.defaultText}
        onClick={() => {
          onReset(message.defaultText);
          save.mutate({ kind: message.kind, text: null }, feedback);
        }}
      >
        {message.commonKind ? Copy.editor.returning.reset : Copy.editor.reset}
      </Button>
    </div>
  );
}
