import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { anonymize, Placeholder } from '@app/core';
import * as z from 'zod';
import { failureKindSchema, Verdict, verdictSchema, type FailureKind } from './taxonomy.ts';
import { Speaker } from './transcript.ts';

// H-72: the golden set. Each case is one reply of the assistant with the conversation before it
// and the owner's label. Real cases are anonymized and live only in *.local.json (gitignored).

export const GoldenSource = {
  approved: 'draft_approved',
  edited: 'draft_edited',
  discarded: 'draft_discarded',
  /** H-79: the professional marked the answer "Resposta errada" in the panel. */
  rated: 'answer_rated',
  fictitious: 'fictitious',
} as const;
export type GoldenSource = (typeof GoldenSource)[keyof typeof GoldenSource];

export const lineSchema = z.object({
  speaker: z.enum([Speaker.patient, Speaker.clinic, Speaker.tool]),
  text: z.string(),
});

export const labelSchema = z.object({
  verdict: verdictSchema,
  kinds: z.array(failureKindSchema),
  note: z.string(),
});
export type Label = z.infer<typeof labelSchema>;

export const goldenCaseSchema = z.object({
  id: z.string().min(1),
  source: z.enum(Object.values(GoldenSource)),
  /** The source of truth for the judge: services, prices, hours, rules. */
  facts: z.string(),
  /** The conversation before the reply. */
  lines: z.array(lineSchema),
  reply: z.string(),
  /** What the owner sent instead, when they edited the draft. */
  ownerVersion: z.string().optional(),
  /** Hint from what the owner did with the draft; the label is what counts. */
  suggested: verdictSchema,
  /** Filled by the owner; null while not labeled. */
  label: labelSchema.nullable(),
});
export type GoldenCase = z.infer<typeof goldenCaseSchema>;
export type LabeledCase = GoldenCase & { label: Label };

const goldenFileSchema = z.array(goldenCaseSchema);
const JSON_INDENT = 2;

export function readGolden(path: string): GoldenCase[] {
  if (!existsSync(path)) return [];
  return goldenFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

export function writeGolden(path: string, cases: readonly GoldenCase[]): void {
  writeFileSync(path, JSON.stringify(cases, null, JSON_INDENT) + '\n');
}

export function labeledOnly(cases: readonly GoldenCase[]): LabeledCase[] {
  return cases.filter((item): item is LabeledCase => item.label !== null);
}

/** Existing cases (and their labels) stay; only new ids are added. */
export function mergeGolden(
  existing: readonly GoldenCase[],
  incoming: readonly GoldenCase[],
): GoldenCase[] {
  const known = new Set(existing.map((item) => item.id));
  return [...existing, ...incoming.filter((item) => !known.has(item.id))];
}

export const DraftAuthor = {
  patient: 'patient',
  ai: 'ai',
  human: 'human',
  system: 'system',
} as const;
type Author = (typeof DraftAuthor)[keyof typeof DraftAuthor];

/** One approved, edited or discarded draft as read from the database (turns + messages). */
export interface DraftRow {
  turnId: string;
  discarded: boolean;
  draft: string;
  /** The outbound message that followed the draft; null when discarded. */
  sent: { text: string; author: Author } | null;
  /** Messages before the draft, oldest first. */
  history: readonly { author: Author; text: string }[];
  /** Contact and professional names to mask. */
  names: readonly string[];
  facts: string;
}

// Prices and times are the clinic's facts, not personal data: kept so the judge can check them.
const KEEP = [Placeholder.money, Placeholder.time];

export function toCandidate(row: DraftRow): GoldenCase {
  const mask = (text: string) => anonymize(text, row.names, KEEP);
  const source = sourceOf(row);
  const edited = source === GoldenSource.edited && row.sent;
  return {
    id: row.turnId,
    source,
    facts: mask(row.facts),
    lines: historyLines(row.history, mask),
    reply: mask(row.draft),
    ...(edited ? { ownerVersion: mask(edited.text) } : {}),
    suggested: source === GoldenSource.approved ? Verdict.pass : Verdict.fail,
    label: null,
  };
}

type History = DraftRow['history'];

function historyLines(history: History, mask: (text: string) => string) {
  return history.flatMap((message) => {
    if (message.author === DraftAuthor.system) return [];
    const speaker = message.author === DraftAuthor.patient ? Speaker.patient : Speaker.clinic;
    return [{ speaker, text: mask(message.text) }];
  });
}

/** H-79: one answer the professional rated wrong; their reason is already the label. */
export interface RatedRow {
  messageId: string;
  reason: FailureKind;
  reply: string;
  history: History;
  names: readonly string[];
  facts: string;
}

export function toRatedCase(row: RatedRow): GoldenCase {
  const mask = (text: string) => anonymize(text, row.names, KEEP);
  return {
    id: row.messageId,
    source: GoldenSource.rated,
    facts: mask(row.facts),
    lines: historyLines(row.history, mask),
    reply: mask(row.reply),
    suggested: Verdict.fail,
    label: { verdict: Verdict.fail, kinds: [row.reason], note: '' },
  };
}

function sourceOf(row: DraftRow): GoldenSource {
  if (row.discarded || !row.sent) return GoldenSource.discarded;
  const unchanged = row.sent.author === DraftAuthor.ai && row.sent.text === row.draft;
  return unchanged ? GoldenSource.approved : GoldenSource.edited;
}
