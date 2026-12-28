import { useAui } from '@assistant-ui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import { afterApply, appliedParts, Role, type ChangeChoice } from './chat-model';
import { applyChanges, gapsQuery, type Applied } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** Mirrors apps/api/src/config-text/routes.ts. */
const HINTS: Readonly<Record<string, string>> = {
  time_taken: Copy.timeTakenHint,
  busy: Copy.busyHint,
  not_sent: Copy.notSentHint,
};
const warn = (code: string | undefined) => {
  notifyError(Copy.applyFailed, HINTS[code ?? ''] ?? Copy.applyFailedHint);
};

/**
 * Applies, then the chat goes on by itself with the next point missing. When it stops half-way the
 * card is settled with what went in: offering it all again would send a message twice (H-289).
 */
export function useApply(choice: ChangeChoice, onApplied: (done: ChangeChoice) => void) {
  const client = useQueryClient();
  const chat = useAui();
  return useMutation({
    mutationFn: (changes: Record<string, unknown>[]) => applyChanges(changes),
    // Either way: a failure half-way still changed something, and every screen reads it again.
    onSettled: () => client.invalidateQueries(),
    onSuccess: async ({ applied, error }: Applied) => {
      const done = afterApply(choice, applied);
      onApplied(done);
      if (error) warn(error);
      const missing = await client.query({ ...gapsQuery, staleTime: 0 }).catch(() => undefined);
      const content = appliedParts(missing?.gaps, done);
      chat.thread.append({ role: Role.assistant, content, startRun: false });
    },
    onError: (error) => {
      warn(error instanceof ApiError ? error.code : undefined);
    },
  });
}
