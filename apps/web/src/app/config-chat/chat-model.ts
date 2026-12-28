import type { ThreadMessageLike } from '@assistant-ui/react';
import {
  ChatRole,
  type ChatList,
  type ChatLine,
  type ConfigGap,
  type ProposedChange,
  type ScreenLink,
} from './config-chat-api';
import type { Answered } from '../results/insights-api';
import { hintAfter } from './chat-topics';
import { ConfigChatCopy as Copy } from './config-chat-copy';

// H-276: the chat's messages as assistant-ui parts. The opening and the "next point" are written
// here from the list the server computes, never by the model. Pure, so tested.

export const PartType = { text: 'text', data: 'data' } as const;
export const DataPart = {
  changes: 'changes',
  links: 'links',
  lists: 'lists',
  answers: 'answers',
} as const;
export const Role = { user: 'user', assistant: 'assistant' } as const;

export interface ChangeCardData {
  id: string;
  changes: ProposedChange[];
}

export interface ChangeChoice {
  picked: ProposedChange[];
  skipped: ProposedChange[];
}

/** `left`: positions the owner unticked. */
export const splitChanges = (
  changes: readonly ProposedChange[],
  left: readonly number[],
): ChangeChoice => ({
  picked: changes.filter((_, index) => !left.includes(index)),
  skipped: changes.filter((_, index) => left.includes(index)),
});

/** What went in and what did not, when "Aplicar" stopped half-way (H-289). */
export const afterApply = ({ picked, skipped }: ChangeChoice, applied: number): ChangeChoice => ({
  picked: picked.slice(0, applied),
  skipped: [...skipped, ...picked.slice(applied)],
});

export const textPart = (text: string) => ({ type: PartType.text, text }) as const;
export const linksPart = (links: ScreenLink[]) =>
  ({ type: PartType.data, name: DataPart.links, data: links }) as const;
export const listsPart = (lists: ChatList[]) =>
  ({ type: PartType.data, name: DataPart.lists, data: lists }) as const;
export const answersPart = (answers: Answered[]) =>
  ({ type: PartType.data, name: DataPart.answers, data: answers }) as const;
export const changesPart = (data: ChangeCardData) =>
  ({ type: PartType.data, name: DataPart.changes, data }) as const;
type Part = ReturnType<typeof textPart | typeof linksPart | typeof changesPart>;

/** One gap: what is wrong, the question that settles it here, and the screen as the other way. */
const gapParts = (intro: string, gap: ConfigGap): Part[] => [
  textPart([intro, gap.text, gap.ask].filter(Boolean).join('\n\n')),
  linksPart([gap.link]),
];

/** `undefined`: the list could not be read, so nothing is claimed about it. */
export function openingParts(gaps: readonly ConfigGap[] | undefined): Part[] {
  if (!gaps) return [textPart(Copy.helloPlain)];
  const [first] = gaps;
  return first ? gapParts(Copy.helloMissing(gaps.length), first) : [textPart(Copy.helloReady)];
}

/** What was left out is said by name: the model reads it and does not take it as applied. */
export function appliedParts(
  gaps: readonly ConfigGap[] | undefined,
  { picked, skipped }: ChangeChoice = { picked: [], skipped: [] },
): Part[] {
  const done =
    skipped.length > 0 ? Copy.appliedSome(skipped.map(({ title }) => title)) : Copy.applied;
  if (!gaps) return [textPart(done)];
  const [first] = gaps;
  const hint = hintAfter(picked.map(({ change }) => change.kind));
  return first
    ? gapParts(`${done} ${Copy.next}`, first)
    : [textPart(`${done} ${hint ?? Copy.allDone}`)];
}

interface MessageLike {
  role: ThreadMessageLike['role'];
  content: readonly { type: string; text?: string }[];
}

const MAX_LINES = 30; // same limits as the API
const MAX_TEXT = 1_000;

/** What the server reads: the words of both sides, the oldest dropped first. */
export function toLines(messages: readonly MessageLike[]): ChatLine[] {
  return messages
    .map(({ role, content }) => ({
      role: role === Role.user ? ChatRole.owner : ChatRole.assistant,
      text: content
        .flatMap((part) => (part.type === PartType.text && part.text ? [part.text] : []))
        .join('\n')
        .trim()
        .slice(0, MAX_TEXT),
    }))
    .filter((line) => line.text.length > 0)
    .slice(-MAX_LINES);
}
