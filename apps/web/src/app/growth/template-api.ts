import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/notifications/{template-routes,template-view}.ts (H-214).

export const TemplatesPath = '/api/notifications/message-templates';

export const TemplateState = {
  pending: 'pending',
  rejected: 'rejected',
  paused: 'paused',
} as const;
export type TemplateState = (typeof TemplateState)[keyof typeof TemplateState];

export interface TemplateAttempt {
  text: string;
  status: TemplateState;
  /** Meta's rejection code (INVALID_FORMAT, PROMOTIONAL...), when it gave one. */
  reason: string | null;
  submittedAt: string;
}

export interface TemplateMessage {
  kind: string;
  defaultText: string;
  /** What goes out now: the approved version, or the default. */
  currentText: string;
  custom: boolean;
  placeholders: string[];
  /** Added by the system after the text (how to answer, opt-out). */
  systemLine: string | null;
  buttons: string[] | null;
  attempt: TemplateAttempt | null;
  nextSubmitAt: string | null;
}

export interface TemplatesView {
  /** False without a connected Cloud API number: the QR code connection has no templates. */
  available: boolean;
  examples: Record<string, string>;
  messages: TemplateMessage[];
}

export const useMessageTemplates = () =>
  useQuery({ queryKey: [TemplatesPath], queryFn: () => api<TemplatesView>(TemplatesPath) });

export function useSubmitTemplate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: string; text: string | null }) =>
      api<TemplatesView>(TemplatesPath, { method: 'PUT', body }),
    onSuccess: (data) => client.setQueryData([TemplatesPath], data),
  });
}

export function useCancelTemplate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (kind: string) =>
      api<TemplatesView>(`${TemplatesPath}/${kind}`, { method: 'DELETE' }),
    onSuccess: (data) => client.setQueryData([TemplatesPath], data),
  });
}
