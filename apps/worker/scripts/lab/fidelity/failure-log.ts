import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FidelityRecord } from '../record.ts';
import type { ScenarioRun } from '../scenario/runner.ts';

// H-156: a live scenario that failed is saved whole (the lines of the conversation, the tools the
// model called and the failed assertions) so the next run is diagnosable. Fictitious data only;
// the folder is gitignored (apps/worker/scripts/lab/data/) and never read back by the battery.

export const FAILURES_DIR = new URL('../data/fidelity-failures/', import.meta.url).pathname;
const INDENT = 2;
const UNSAFE = /[^a-z0-9-]+/gi;
const PREVIEW_CHARS = 120;

/** The failed runs that were expected to pass: a worst tape that fails on purpose is no news. */
export const worthSaving = (record: FidelityRecord): boolean =>
  record.expectedPass && !record.passed;

export const failureFile = (record: FidelityRecord): string =>
  `${record.id.replace(UNSAFE, '_')}.json`;

export function failureTranscript(record: FidelityRecord, run: ScenarioRun) {
  return {
    id: record.id,
    failures: record.failures,
    error: run.error,
    lines: run.conversation.lines,
    turns: run.turns.map((turn) => ({
      tools: turn.tools,
      sent: turn.sent,
      state: turn.state,
      // H-197: the draft text and violation names of each blocked attempt (lab only).
      blocked: turn.blockedDrafts,
    })),
  };
}

/** H-197: one short line per blocked draft of the run, for the failure printout (lab only). */
export function blockedLines(run: ScenarioRun): string[] {
  return run.turns.flatMap((turn) =>
    turn.blockedDrafts.map(
      (draft) =>
        `  rascunho bloqueado (${draft.violations.join(', ')}): ${draft.text.slice(0, PREVIEW_CHARS)}`,
    ),
  );
}

/** Writes the transcript when the run failed; returns the file, or null when nothing was saved. */
export function saveFailure(
  { record, run }: { record: FidelityRecord; run: ScenarioRun },
  dir: string = FAILURES_DIR,
): string | null {
  if (!worthSaving(record)) return null;
  mkdirSync(dir, { recursive: true });
  const file = join(dir, failureFile(record));
  writeFileSync(file, JSON.stringify(failureTranscript(record, run), null, INDENT));
  return file;
}
