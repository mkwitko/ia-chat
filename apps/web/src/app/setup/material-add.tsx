import { useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { AreaField, TextField } from './fields';
import {
  FILE_ACCEPT,
  fileBase64,
  MAX_FILE_BYTES,
  useAddSource,
  type NewSource,
} from './material-api';
import { MaterialCopy as Copy } from './material-copy';

const Mode = { file: 'file', text: 'text', site: 'site' } as const;
type Mode = (typeof Mode)[keyof typeof Mode];
const MODES: readonly { mode: Mode; label: string }[] = [
  { mode: Mode.file, label: Copy.tabFile },
  { mode: Mode.text, label: Copy.tabText },
  { mode: Mode.site, label: Copy.tabSite },
];
const TOO_BIG = 'material_too_big';
const MAX_NAME = 120;
const MAX_TEXT = 60_000;

/** One way to add at a time: a file, pasted text or a page of the site (H-78). */
export function MaterialAdd() {
  const [mode, setMode] = useState<Mode>(Mode.file);
  const add = useAddSource();
  const send = (body: NewSource, onDone?: () => void) => {
    add.mutate(body, {
      onSuccess: () => {
        toast.success(Copy.added);
        onDone?.();
      },
      onError: (error) => {
        notifyError(Copy.error(error instanceof ApiError ? error.code : undefined), '');
      },
    });
  };
  return (
    <div className="grid gap-4 rounded-xl border p-4">
      <div role="tablist" className="flex flex-wrap gap-2">
        {MODES.map((item) => (
          <Button
            key={item.mode}
            type="button"
            role="tab"
            aria-selected={mode === item.mode}
            variant={mode === item.mode ? 'default' : 'outline'}
            onClick={() => {
              setMode(item.mode);
            }}
          >
            {item.label}
          </Button>
        ))}
      </div>
      {mode === Mode.file && <FileAdd pending={add.isPending} send={send} />}
      {mode === Mode.text && <TextAdd pending={add.isPending} send={send} />}
      {mode === Mode.site && <SiteAdd pending={add.isPending} send={send} />}
    </div>
  );
}

interface AddProps {
  pending: boolean;
  send: (body: NewSource, onDone?: () => void) => void;
}

function FileAdd({ pending, send }: Readonly<AddProps>) {
  const input = useRef<HTMLInputElement>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      notifyError(Copy.error(TOO_BIG), '');
      return;
    }
    send({ kind: Mode.file, name: file.name, data: await fileBase64(file) });
  };
  return (
    <div className="grid justify-items-start gap-2">
      <input
        ref={input}
        type="file"
        accept={FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <Button type="button" pending={pending} onClick={() => input.current?.click()}>
        <Upload aria-hidden="true" />
        {Copy.pickFile}
      </Button>
      <p className="text-sm text-muted-foreground">{Copy.fileHint}</p>
    </div>
  );
}

function TextAdd({ pending, send }: Readonly<AddProps>) {
  const id = useId();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send({ kind: Mode.text, name, text }, () => {
          setName('');
          setText('');
        });
      }}
    >
      <TextField
        id={`${id}-name`}
        label={Copy.textName}
        value={name}
        onChange={setName}
        required
        maxLength={MAX_NAME}
        placeholder={Copy.textNamePlaceholder}
      />
      <AreaField
        id={`${id}-text`}
        label={Copy.textBody}
        value={text}
        onChange={setText}
        required
        maxLength={MAX_TEXT}
        rows={8}
        placeholder={Copy.textBodyPlaceholder}
      />
      <Button type="submit" pending={pending} className="justify-self-start">
        {Copy.add}
      </Button>
    </form>
  );
}

function SiteAdd({ pending, send }: Readonly<AddProps>) {
  const id = useId();
  const [url, setUrl] = useState('');
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send({ kind: Mode.site, url: url.trim() }, () => {
          setUrl('');
        });
      }}
    >
      <TextField
        id={`${id}-url`}
        label={Copy.siteUrl}
        value={url}
        onChange={setUrl}
        type="url"
        inputMode="url"
        pattern="https://.*"
        required
        placeholder="https://"
        hint={Copy.siteHint}
      />
      <Button type="submit" pending={pending} className="justify-self-start">
        {Copy.add}
      </Button>
    </form>
  );
}
