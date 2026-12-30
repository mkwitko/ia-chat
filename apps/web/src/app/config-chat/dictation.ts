import type { DictationAdapter } from '@assistant-ui/react';
import { notifyError } from '@/lib/notify';
import { closedReason } from './chat-adapter';
import { transcribe } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

// H-276: speak instead of typing. The phone records, our API writes it down (the same route the
// clients' audios take) and the text lands in the field, to be read before it is sent.

const MAX_RECORDING_MS = 120_000;
const DATA_URL_COMMA = ',';

const Phase = { starting: 'starting', running: 'running', ended: 'ended' } as const;
const INACTIVE: RecordingState = 'inactive';

type Listener<T> = (value: T) => void;

function listeners<T>() {
  const all = new Set<Listener<T>>();
  return {
    add: (listener: Listener<T>) => {
      all.add(listener);
      return () => {
        all.delete(listener);
      };
    },
    emit: (value: T) => {
      for (const listener of all) listener(value);
    },
  };
}

const base64Of = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error('unreadable audio'));
    };
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.slice(url.indexOf(DATA_URL_COMMA) + 1));
    };
    reader.readAsDataURL(blob);
  });

class Recording implements DictationAdapter.Session {
  status: DictationAdapter.Status = { type: Phase.starting };
  private readonly speech = listeners<DictationAdapter.Result>();
  private readonly started = listeners<undefined>();
  private readonly ended = listeners<DictationAdapter.Result>();
  private recorder: Promise<MediaRecorder | null> = Promise.resolve(null);
  private readonly chunks: Blob[] = [];
  private timer: number | undefined;

  start(): this {
    this.recorder = this.open();
    return this;
  }

  onSpeech = this.speech.add;
  onSpeechStart = (listener: () => void) => this.started.add(listener);
  onSpeechEnd = this.ended.add;

  private async open(): Promise<MediaRecorder | null> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = ({ data }) => this.chunks.push(data);
      if (this.over()) {
        release(recorder);
        return null;
      }
      recorder.start();
      this.status = { type: Phase.running };
      this.started.emit(undefined);
      this.timer = window.setTimeout(() => void this.stop(), MAX_RECORDING_MS);
      return recorder;
    } catch {
      notifyError(Copy.micBlocked, Copy.micBlockedHint);
      this.finish('error');
      return null;
    }
  }

  /** A method, so the check after an `await` is not narrowed away. */
  private over(): boolean {
    return this.status.type === Phase.ended;
  }

  private finish(reason: 'stopped' | 'cancelled' | 'error') {
    window.clearTimeout(this.timer);
    this.status = { type: Phase.ended, reason };
    this.ended.emit({ transcript: '' });
  }

  stop = async (): Promise<void> => {
    const recorder = await this.recorder;
    if (!recorder || recorder.state === INACTIVE) return;
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.stop();
    await stopped;
    release(recorder);
    try {
      const { text } = await transcribe(await base64Of(new Blob(this.chunks)));
      if (this.over()) return;
      if (text) this.speech.emit({ transcript: text, isFinal: true });
      else notifyError(Copy.notHeard, Copy.notHeardHint);
    } catch (error) {
      const closed = closedReason(error);
      if (closed) notifyError(closed.text, Copy.limitHint);
      else notifyError(Copy.notHeard, Copy.notHeardHint);
    }
    this.finish('stopped');
  };

  cancel = (): void => {
    this.finish('cancelled');
    void this.recorder.then((recorder) => {
      if (recorder) release(recorder);
    });
  };
}

/** Turns the microphone light off. */
function release(recorder: MediaRecorder): void {
  for (const track of recorder.stream.getTracks()) track.stop();
}

/** Undefined where the browser cannot record: the button is not shown. */
export const dictation: DictationAdapter | undefined =
  'MediaRecorder' in window && 'mediaDevices' in navigator
    ? { listen: () => new Recording().start(), disableInputDuringDictation: true }
    : undefined;
