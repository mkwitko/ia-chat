import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import type * as z from 'zod';

// Results of a long run, one JSON per line: a run that stops (budget, crash) resumes by skipping
// the ids already in the file.

export function readRecords<T>(path: string, schema: z.ZodType<T>): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => schema.parse(JSON.parse(line)));
}

export function appendRecord(path: string, record: unknown): void {
  appendFileSync(path, JSON.stringify(record) + '\n');
}
