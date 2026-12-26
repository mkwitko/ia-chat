import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { KEPT_TABLES } from './erase.ts';

// A table added later and forgotten here leaves data behind or, with a foreign key, stops the whole
// erasure of a closed account.

const SCHEMA = new URL('../../../../packages/db/prisma/schema/', import.meta.url);
const ERASE = readFileSync(new URL('./erase.ts', import.meta.url), 'utf8');
/** Deleted by the SQL function of the append-only tables, or with the message (cascade). */
const ELSEWHERE = ['consent_events', 'contact_stage_events', 'image_readings'];

const models = readdirSync(SCHEMA)
  .map((file) => readFileSync(new URL(file, SCHEMA), 'utf8'))
  .flatMap((text) => [...text.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)])
  .filter(([, , body = '']) => body.includes('@map("tenant_id")'))
  .map(([, name = '', body = '']) => ({
    client: name.charAt(0).toLowerCase() + name.slice(1),
    table: /@@map\("(\w+)"\)/.exec(body)?.[1] ?? name,
  }));

it('every tenant table is erased or kept on purpose', () => {
  expect(models.length).toBeGreaterThan(40);
  const forgotten = models.filter(
    ({ client, table }) =>
      !ERASE.includes(`.${client}.deleteMany`) && ![...KEPT_TABLES, ...ELSEWHERE].includes(table),
  );
  expect(forgotten).toEqual([]);
});
