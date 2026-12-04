import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/conversations/learning-routes.ts (H-79).

/** Mirrors FailureKind in packages/ai/eval/taxonomy.ts. */
export const FailureKind = {
  inventedFact: 'invented_fact',
  wrongPriceOrTime: 'wrong_price_or_time',
  missedHandoff: 'missed_handoff',
  missedUrgency: 'missed_urgency',
  clinicalAdvice: 'clinical_advice',
  toneOff: 'tone_off',
  tooLong: 'too_long',
  askedTooMuch: 'asked_too_much',
  ignoredQuestion: 'ignored_question',
  wrongTool: 'wrong_tool',
  privacyLeak: 'privacy_leak',
  unwantedHandoff: 'unwanted_handoff',
  ignoredDateTime: 'ignored_date_time',
  closedDayOffered: 'closed_day_offered',
  repeated: 'repeated',
  wrongIdentity: 'wrong_identity',
} as const;
export type FailureKind = (typeof FailureKind)[keyof typeof FailureKind];
export const FAILURE_KINDS: readonly FailureKind[] = Object.values(FailureKind);

export const LearnKind = { reply: 'reply', rating: 'rating' } as const;
export type LearnKind = (typeof LearnKind)[keyof typeof LearnKind];

export const SaveAs = { knowledge: 'knowledge', tone: 'tone', none: 'none' } as const;
export type SaveAs = (typeof SaveAs)[keyof typeof SaveAs];

export interface LearnDraft {
  kind: LearnKind;
  question: string;
  answer: string;
  healthRemoved: boolean;
}

export interface LearnSave {
  question: string;
  answer: string;
  saveAs: SaveAs;
  reason?: FailureKind;
}

export interface LearnTarget {
  conversationId: string;
  messageId: string;
}

const pathOf = ({ conversationId, messageId }: LearnTarget) =>
  `/api/conversations/${conversationId}/messages/${messageId}/learning`;

/** The anonymized draft, read only when the dialog opens. */
export function useLearnDraft(target: LearnTarget | null) {
  return useQuery({
    queryKey: ['learning', target?.messageId],
    queryFn: () => (target ? api<LearnDraft>(pathOf(target)) : Promise.reject(new Error())),
    enabled: target !== null,
    staleTime: 0,
  });
}

export function useSaveLearning(target: LearnTarget) {
  return useMutation({
    mutationFn: (body: LearnSave) => api(pathOf(target), { method: 'POST', body }),
  });
}
