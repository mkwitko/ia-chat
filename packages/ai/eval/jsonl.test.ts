import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import * as z from 'zod';
import { appendRecord, readRecords } from './jsonl.ts';

const root = mkdtempSync(join(tmpdir(), 'jsonl-'));
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('jsonl', () => {
  it('creates the missing directory on the first append (fresh checkout)', () => {
    const path = join(root, 'data', 'nested', 'run.jsonl');
    appendRecord(path, { id: 'a' });
    expect(readRecords(path, z.object({ id: z.string() }))).toEqual([{ id: 'a' }]);
  });
});
