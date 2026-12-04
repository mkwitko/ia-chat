import { useState } from 'react';
import { PLAYBOOK_MAX_STEPS, type PlaybookStep } from './playbook-api';

// The roteiro's draft: edit, toggle, reorder, add and remove before one "Salvar" (H-77).

interface DraftStep extends PlaybookStep {
  /** Stable React key, so reordering keeps each input's focus and animation. */
  key: number;
}

let nextKey = 0;
const keyed = (steps: readonly PlaybookStep[]): DraftStep[] =>
  steps.map((step) => ({ ...step, key: nextKey++ }));

/** Pure list moves, kept apart so they can be tested without React. */
export function moved<T>(list: readonly T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(target, 0, item);
  return next;
}

/** What is sent: trimmed, blank steps dropped, keys stripped. */
export function cleaned(list: readonly PlaybookStep[]): PlaybookStep[] {
  return list
    .map((step) => ({ text: step.text.trim(), enabled: step.enabled }))
    .filter((step) => step.text.length > 0);
}

/** What the assistant follows, in order: the steps that are on and not blank (the preview). */
export const followed = (list: readonly PlaybookStep[]): string[] =>
  cleaned(list)
    .filter((step) => step.enabled)
    .map((step) => step.text);

export function useSteps(initial: readonly PlaybookStep[]) {
  const [list, setList] = useState(() => keyed(initial));
  return {
    list,
    change: (index: number, change: Partial<PlaybookStep>) => {
      setList(list.map((step, at) => (at === index ? { ...step, ...change } : step)));
    },
    move: (index: number, offset: number) => {
      setList(moved(list, index, offset));
    },
    remove: (index: number) => {
      setList(list.filter((_, at) => at !== index));
    },
    add: () => {
      if (list.length < PLAYBOOK_MAX_STEPS)
        setList([...list, ...keyed([{ text: '', enabled: true }])]);
    },
    reset: (steps: readonly PlaybookStep[]) => {
      setList(keyed(steps));
    },
    cleaned: () => cleaned(list),
  };
}
export type StepsApi = ReturnType<typeof useSteps>;
