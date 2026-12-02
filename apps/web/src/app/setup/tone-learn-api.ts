import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ToneAnswers } from './setup-api';

// Mirrors apps/api/src/setup/tone-learn: a proposal only; nothing is saved by this call.

export interface LearnedStyle {
  summary: string;
  style: Pick<ToneAnswers, 'formality' | 'emoji' | 'length'>;
  examples: string[];
}
export interface LearnResult {
  proposal: LearnedStyle | null;
  used: number;
  needed: number;
}
export interface LearnInput {
  conversationIds: string[];
  pasted: string[];
}

export const useLearnTone = () =>
  useMutation({
    mutationFn: (body: LearnInput) => api<LearnResult>('/api/tone/learn', { method: 'POST', body }),
  });
