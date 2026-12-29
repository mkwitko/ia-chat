import { useAui } from '@assistant-ui/react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { AutoMessageCopy } from '../../growth/auto-message-copy';
import { changesPart, Role, textPart } from '../chat-model';
import { TemplateCopy as Copy } from './template-copy';
import type { Template, TypedChange } from './template-types';
import { previewChanges, type TemplateCard } from './templates-api';

/** The reasons of core's chat-templates.ts; a message text has the ones of its editor. */
const REASONS: Readonly<Record<string, string>> = {
  ...AutoMessageCopy.editor.invalid,
  target_missing: Copy.gone,
  invalid: Copy.invalid,
};
const UNPROCESSABLE = 422;
const BAD_REQUEST = 400;

export function refusalText(error: unknown): string {
  if (!(error instanceof ApiError)) return Copy.failed;
  if (error.status === UNPROCESSABLE) return REASONS[error.reason ?? ''] ?? Copy.invalid;
  return error.status === BAD_REQUEST ? Copy.invalid : Copy.failed;
}

/** Puts the filled template in the conversation, as a request and its card. No model runs. */
export function usePreview(template: Template, onDone: () => void) {
  const chat = useAui();
  const [refused, setRefused] = useState<string>();
  const add = ({ changes, notes }: TemplateCard) => {
    if (changes.length === 0) {
      setRefused(Copy.same);
      return;
    }
    const asked = [textPart(template.label)];
    const card = changesPart({ id: crypto.randomUUID(), changes });
    const answer = [textPart([Copy.ready, ...notes].join('\n\n')), card];
    chat.thread.append({ role: Role.user, content: asked, startRun: false });
    chat.thread.append({ role: Role.assistant, content: answer, startRun: false });
    onDone();
  };
  const preview = useMutation({
    mutationFn: previewChanges,
    onSuccess: add,
    onError: (error) => {
      setRefused(refusalText(error));
    },
  });
  const send = (changes: TypedChange[]) => {
    setRefused(changes.length === 0 ? Copy.same : undefined);
    if (changes.length > 0) preview.mutate(changes);
  };
  return { send, refused, pending: preview.isPending };
}
