import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { MessagePreview } from '../account-settings/notice-card';
import { notifySaveError } from '../setup/feedback';
import { AreaField } from '../setup/fields';
import { AutoMessageCopy as AutoCopy } from './auto-message-copy';
import { withPlaceholder } from './auto-message-model';
import { useSubmitTemplate, type TemplateMessage, type TemplatesView } from './template-api';
import { TemplateCopy as Copy } from './template-copy';
import { previewOf, problemLines, startText } from './template-model';

const UNPROCESSABLE = 422;
const MAX_TEXT = 1000;
const PLACEHOLDER_LABELS: Record<string, string> = AutoCopy.placeholderLabels;
const LABELS: Record<string, string> = AutoCopy.labels;

interface EditorProps {
  message: TemplateMessage;
  examples: Record<string, string>;
  onClose: () => void;
}

/** H-214: the text, chips, live preview and the way to send it to Meta's review. */
export function TemplateEditor({ message, examples, onClose }: Readonly<EditorProps>) {
  const [text, setText] = useState(startText(message));
  const { send, pending, problems } = useSend(message.kind, onClose);
  return (
    <form
      className="grid gap-4"
      aria-label={Copy.editOf(LABELS[message.kind] ?? message.kind)}
      onSubmit={(event) => {
        event.preventDefault();
        send(text.trim());
      }}
    >
      <AreaField
        id={`template-${message.kind}`}
        label={Copy.editor.label}
        hint={Copy.editor.hint}
        value={text}
        onChange={setText}
        maxLength={MAX_TEXT}
        rows={6}
      />
      <Chips
        names={message.placeholders}
        onPick={(name) => {
          setText((now) => withPlaceholder(now, name));
        }}
      />
      <MessagePreview
        label={Copy.editor.preview}
        text={previewOf({ text, systemLine: message.systemLine, examples })}
      />
      <SystemLine line={message.systemLine} />
      <Problems lines={problems} />
      <p className="text-sm text-muted-foreground">{Copy.editor.warning}</p>
      <EditorActions pending={pending} empty={!text.trim()} onClose={onClose} />
    </form>
  );
}

function SystemLine({ line }: Readonly<{ line: string | null }>) {
  if (!line) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {Copy.editor.systemLine} “{line}”
    </p>
  );
}

function EditorActions(props: Readonly<{ pending: boolean; empty: boolean; onClose: () => void }>) {
  return (
    <div className="flex flex-wrap gap-3">
      <Button type="submit" pending={props.pending} disabled={props.empty}>
        {Copy.send}
      </Button>
      <Button type="button" variant="outline" onClick={props.onClose}>
        {Copy.close}
      </Button>
    </div>
  );
}

/** H-298: a text already approved goes back into use, with nothing in review. */
export const sentLine = (view: TemplatesView, kind: string): string =>
  view.messages.find((one) => one.kind === kind)?.attempt ? Copy.sent : Copy.reused;

/** Sends the text; a 422 leaves the list of what Meta would refuse, other failures a toast. */
function useSend(kind: string, onClose: () => void) {
  const submit = useSubmitTemplate();
  const [problems, setProblems] = useState<string[]>([]);
  const send = (text: string) => {
    submit.mutate(
      { kind, text },
      {
        onSuccess: (view) => {
          setProblems([]);
          toast.success(sentLine(view, kind));
          onClose();
        },
        onError: (error) => {
          const lines = error instanceof ApiError ? refusal(error) : [];
          setProblems(lines);
          if (lines.length === 0) reportFailure(error);
        },
      },
    );
  };
  return { send, pending: submit.isPending, problems };
}

function Problems({ lines }: Readonly<{ lines: string[] }>) {
  if (lines.length === 0) return null;
  return (
    <ul role="alert" className="grid gap-1 text-sm text-destructive">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** A 422 lists what Meta would refuse; the other answers have one sentence each. */
function refusal(error: ApiError): string[] {
  return error.status === UNPROCESSABLE ? problemLines(error.reason) : [];
}

export function reportFailure(error: Error) {
  const line = error instanceof ApiError && error.code ? Copy.errors[error.code] : undefined;
  if (line) notifyError(line);
  else notifySaveError(error);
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
    </div>
  );
}
