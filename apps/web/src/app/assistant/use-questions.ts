import { useState } from 'react';
import {
  ANAMNESIS_MAX_QUESTIONS,
  ANAMNESIS_MAX_OPTIONS,
  ANAMNESIS_MIN_OPTIONS,
  QuestionKind,
  type Question,
} from './anamnesis-api';
import { moved } from './use-steps';

// The questionnaire's draft (H-81): edit, toggle, reorder, add and remove before one "Salvar".

interface DraftQuestion extends Question {
  key: number;
}

let nextKey = 0;
const keyed = (list: readonly Question[]): DraftQuestion[] =>
  list.map((question) => ({ ...question, key: nextKey++ }));

const BLANK: Question = { text: '', kind: QuestionKind.text, options: [], enabled: true };
const LINE_BREAK = /\r?\n/;

/** The options typed one per line, trimmed and without blanks. */
export const optionLines = (value: string) =>
  value
    .split(LINE_BREAK)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, ANAMNESIS_MAX_OPTIONS);

/** What is sent: trimmed, blank questions dropped, options only on a single choice. */
export function cleanedQuestions(list: readonly Question[]): Question[] {
  return list
    .map((question) => ({
      text: question.text.trim(),
      kind: question.kind,
      options: question.kind === QuestionKind.choice ? question.options : [],
      enabled: question.enabled,
    }))
    .filter((question) => question.text.length > 0);
}

/** A single choice with fewer than two options would be refused by the API. */
export const missingOptions = (list: readonly Question[]) =>
  list.some(
    (question) =>
      question.kind === QuestionKind.choice && question.options.length < ANAMNESIS_MIN_OPTIONS,
  );

export function useQuestions(initial: readonly Question[]) {
  const [list, setList] = useState(() => keyed(initial));
  return {
    list,
    change: (index: number, change: Partial<Question>) => {
      setList(list.map((question, at) => (at === index ? { ...question, ...change } : question)));
    },
    move: (index: number, offset: number) => {
      setList(moved(list, index, offset));
    },
    remove: (index: number) => {
      setList(list.filter((_, at) => at !== index));
    },
    add: () => {
      if (list.length < ANAMNESIS_MAX_QUESTIONS) setList([...list, ...keyed([BLANK])]);
    },
    reset: (questions: readonly Question[]) => {
      setList(keyed(questions));
    },
  };
}
export type QuestionsApi = ReturnType<typeof useQuestions>;
