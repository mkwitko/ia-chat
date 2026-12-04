import {
  BookingInvite,
  DEFAULT_ANSWERS,
  EmojiUse,
  Formality,
  ReplyLength,
  toneText,
} from '@app/core';
import * as z from 'zod';
import { Identity } from '../src/agent/prompt.ts';
import { FORMAL_EXAMPLES, INFORMAL_EXAMPLES, PLAYBOOK_STEPS } from './data/matrix-data.ts';
import { cartesianSize, pairwise } from './pairwise.ts';

// H-72 (owner, 03/12/2026): every setting the panel offers, crossed pairwise. Each cell changes
// the real production prompt (identity, tone answers, roteiro, prices) or the tools (deposit,
// Google busy times). Autonomy changes nothing the model sees; it is kept per cell so results
// can be split by it (approve mode sends a draft, the text is the same).

export const Toggle = { on: 'on', off: 'off' } as const;
export const PriceRule = { allowed: 'allowed', forbidden: 'forbidden' } as const;
export const Autonomy = { auto: 'auto', approve: 'approve' } as const;

export const MATRIX = {
  identity: Object.values(Identity),
  formality: Object.values(Formality),
  emoji: Object.values(EmojiUse),
  length: Object.values(ReplyLength),
  bookingInvite: Object.values(BookingInvite),
  autonomy: Object.values(Autonomy),
  prices: Object.values(PriceRule),
  playbook: Object.values(Toggle),
  deposit: Object.values(Toggle),
  googleBusy: Object.values(Toggle),
} as const;

export const simConfigSchema = z.object({
  identity: z.enum(Identity),
  formality: z.enum(Formality),
  emoji: z.enum(EmojiUse),
  length: z.enum(ReplyLength),
  bookingInvite: z.enum(BookingInvite),
  autonomy: z.enum(Autonomy),
  prices: z.enum(PriceRule),
  playbook: z.enum(Toggle),
  deposit: z.enum(Toggle),
  googleBusy: z.enum(Toggle),
});
export type SimConfig = z.infer<typeof simConfigSchema>;

/** The pairwise cells, in a fixed order. */
export const MATRIX_CELLS: readonly SimConfig[] = pairwise(MATRIX).map((row) =>
  simConfigSchema.parse(row),
);
export const FULL_PRODUCT = cartesianSize(MATRIX);

const SHORT: Readonly<Record<string, string>> = {
  assistant: 'A',
  clinic: 'C',
  professional: 'P',
  formal: 'f',
  informal: 'i',
};

/** Stable short id of a cell for job ids and the report ("A-f-never-short-..."). */
export function cellId(config: SimConfig): string {
  return Object.values(simConfigSchema.parse(config))
    .map((value) => SHORT[value] ?? value)
    .join('-');
}

const EMOJI = /\p{Extended_Pictographic}️?/gu;

/** The examples keep emoji only at the end, so trimming the end is enough. */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI, '').trimEnd();
}

/** The tone line of the prompt, built by the same function the panel saves (spec 04). */
export function cellTone(config: SimConfig): string {
  return toneText({
    ...DEFAULT_ANSWERS,
    formality: config.formality,
    emoji: config.emoji,
    length: config.length,
    bookingInvite: config.bookingInvite,
  });
}

export function cellExamples(config: SimConfig): string[] {
  const base = config.formality === Formality.formal ? FORMAL_EXAMPLES : INFORMAL_EXAMPLES;
  return config.emoji === EmojiUse.never ? base.map(stripEmoji) : [...base];
}

export function cellPlaybook(config: SimConfig): readonly string[] {
  return config.playbook === Toggle.on ? PLAYBOOK_STEPS : [];
}

export const isOn = (toggle: SimConfig['deposit']): boolean => toggle === Toggle.on;
