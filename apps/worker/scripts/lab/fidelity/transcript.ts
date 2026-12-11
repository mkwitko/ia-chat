import { appendRecord, readRecords } from '@app/ai/lab';
import * as z from 'zod';
import { goldItemSchema } from '../gold-set.ts';
import type { FidelityRecord } from '../record.ts';
import type { ScenarioRun } from '../scenario/runner.ts';

// Owner, 11/12/2026 (H-199): every fidelity execution keeps the conversation next to its record,
// so a later `gold-extend --fidelity` can turn it into a gold item. The record stays lean
// (FidelityRecord has no text); the sidecar `<out>.transcripts.jsonl` holds, per record id, the
// exact judge input (facts, lines with the tool lines, database line) and the turns. Fictional
// data from the lab database; the lab data folder is gitignored.

export const TRANSCRIPT_SUFFIX = '.transcripts.jsonl';
export const transcriptFile = (out: string): string => `${out}${TRANSCRIPT_SUFFIX}`;

const turnSchema = z.object({ tools: z.array(z.unknown()), sent: z.unknown() });
export const transcriptSchema = z.object({
  id: z.string(),
  scenario: z.string(),
  tenantId: z.string(),
  input: goldItemSchema.shape.input,
  turns: z.array(turnSchema),
});
export type Transcript = z.infer<typeof transcriptSchema>;

export function saveTranscript(
  out: string,
  { record, run, input }: { record: FidelityRecord; run: ScenarioRun; input: Transcript['input'] },
): void {
  const transcript: Transcript = {
    id: record.id,
    scenario: record.scenario,
    tenantId: run.conversation.seeded.tenantId,
    input,
    turns: run.turns.map((turn) => ({ tools: turn.tools, sent: turn.sent })),
  };
  appendRecord(transcriptFile(out), transcript);
}

export const readTranscripts = (out: string): Transcript[] =>
  readRecords(transcriptFile(out), transcriptSchema);
