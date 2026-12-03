import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/anamnesis/settings-routes.ts and core `anamnesis/questions.ts` (H-81).

export const ANAMNESIS_MAX_QUESTIONS = 12;
export const ANAMNESIS_MAX_QUESTION_CHARS = 160;
export const ANAMNESIS_MAX_OPTIONS = 6;
export const ANAMNESIS_MAX_OPTION_CHARS = 40;
export const ANAMNESIS_MIN_OPTIONS = 2;

export const QuestionKind = {
  text: 'text',
  yesNo: 'yes_no',
  choice: 'choice',
} as const;
export type QuestionKind = (typeof QuestionKind)[keyof typeof QuestionKind];

/** The only answers of a yes/no question (mirrors core `YES_NO`). */
export const YES_NO = ['Sim', 'Não'] as const;

export const Trigger = {
  afterFirstBooking: 'after_first_booking',
  linkOnly: 'link_only',
} as const;
export type Trigger = (typeof Trigger)[keyof typeof Trigger];

export interface Question {
  text: string;
  kind: QuestionKind;
  options: string[];
  enabled: boolean;
}

export interface AnamnesisSettings {
  enabled: boolean;
  trigger: Trigger;
  questions: Question[];
}
/** `questions: null` = never saved: the screen offers the area's ready questionnaire. */
export type AnamnesisView = Omit<AnamnesisSettings, 'questions'> & { questions: Question[] | null };

const PATH = '/api/assistant/anamnesis';
const KEY = [PATH];
const PUT = 'PUT';

export const useAnamnesis = () =>
  useQuery({ queryKey: KEY, queryFn: () => api<AnamnesisView>(PATH) });

export function useSaveAnamnesis() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AnamnesisSettings) => api<AnamnesisSettings>(PATH, { method: PUT, body }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
