import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/notifications/auto-message-routes.ts (H-212).

export const AutoMessagesPath = '/api/notifications/auto-messages';

/** The message kinds the server lists; the keys of `Automation` that have a text are mapped in the model. */
export const AutoKind = {
  confirmation: 'confirmation',
  reminder: 'reminder',
  riskReminder: 'riskReminder',
  reminderNear: 'reminderNear',
  returnAlert: 'returnAlert',
  satisfaction: 'satisfaction',
  noShow: 'noShow',
  reviewRequest: 'reviewRequest',
  waitlistOffer: 'waitlistOffer',
  anamnesisLink: 'anamnesisLink',
  confirmationReturning: 'confirmationReturning',
  reminderReturning: 'reminderReturning',
  riskReminderReturning: 'riskReminderReturning',
  reminderNearReturning: 'reminderNearReturning',
} as const;
export type AutoKind = (typeof AutoKind)[keyof typeof AutoKind];

export interface AutoMessageView {
  kind: AutoKind;
  /** The business's own text; null = the default. */
  custom: string | null;
  defaultText: string;
  /** The names that can go between braces in this message. */
  placeholders: string[];
  /** The standard template sent outside the 24 h window; null = only inside it. */
  outsideText: string | null;
  /** H-281: this same message for who is already a client; null = it has none. */
  returningKind: AutoKind | null;
  /** H-281: set on the text for existing clients: the message everyone else gets. */
  commonKind: AutoKind | null;
  buttons: string[] | null;
  answerLine: string | null;
  /** The line above is "how to confirm": the text can say it instead (H-293). */
  asksToConfirm: boolean;
  optOutLine: string | null;
}

export interface AutoMessagesView {
  examples: Record<string, string>;
  messages: AutoMessageView[];
}

export const useAutoMessages = () =>
  useQuery({
    queryKey: [AutoMessagesPath],
    queryFn: () => api<AutoMessagesView>(AutoMessagesPath),
  });

export function useSaveAutoMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: AutoKind; text: string | null }) =>
      api<AutoMessagesView>(AutoMessagesPath, { method: 'PUT', body }),
    onSuccess: (data) => client.setQueryData([AutoMessagesPath], data),
  });
}
