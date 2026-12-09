import { randomUUID } from 'node:crypto';
import { createDb, ToolOutcome, type Db } from '@app/db';
import { tool, type ToolSet } from 'ai';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as z from 'zod';
import { recordToolCalls } from './record-tools.ts';

// H-175: every tool call leaves a row (name, outcome, error code) for the failure rate; a recording
// problem never changes what the tool answers.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const BOOM = 'unexpected failure';
const REFUSED = { erro: 'confirmacao_pendente' };
const options = { toolCallId: 'call', messages: [], context: {} };
type Execute = (input: object, options: object) => Promise<unknown>;

const tools: ToolSet = {
  fine: tool({ inputSchema: z.object({}), execute: () => Promise.resolve({ ok: true }) }),
  refuses: tool({ inputSchema: z.object({}), execute: () => Promise.resolve(REFUSED) }),
  breaks: tool({
    inputSchema: z.object({}),
    execute: (): Promise<unknown> => Promise.reject(new Error(BOOM)),
  }),
  plain: tool({ inputSchema: z.object({}) }),
};

let tenantId = '';
beforeEach(async () => {
  tenantId = (await db.client.tenant.create({ data: { name: 'T', slug: `rt-${randomUUID()}` } }))
    .id;
});

const call = (set: ToolSet, name: string) => {
  const execute = set[name]?.execute as Execute;
  return execute({}, options);
};
const rows = () =>
  db.withTenant(tenantId, (tx) =>
    tx.toolCall.findMany({ select: { tool: true, outcome: true, errorCode: true } }),
  );

describe('recordToolCalls', () => {
  it('records ok, refused (with the code) and failed, and still answers as the tool did', async () => {
    const wrapped = recordToolCalls({ db, tenantId }, tools);
    expect(await call(wrapped, 'fine')).toEqual({ ok: true });
    expect(await call(wrapped, 'refuses')).toEqual(REFUSED);
    await expect(call(wrapped, 'breaks')).rejects.toThrow(BOOM);
    const found = await rows();
    expect(found).toHaveLength(3);
    expect(found).toContainEqual({ tool: 'fine', outcome: ToolOutcome.ok, errorCode: null });
    expect(found).toContainEqual({
      tool: 'refuses',
      outcome: ToolOutcome.refused,
      errorCode: REFUSED.erro,
    });
    expect(found).toContainEqual({ tool: 'breaks', outcome: ToolOutcome.failed, errorCode: null });
  });

  it('never stores the error message of a failure (it could hold content)', async () => {
    await call(recordToolCalls({ db, tenantId }, tools), 'breaks').catch(() => undefined);
    expect(JSON.stringify(await rows())).not.toContain(BOOM);
  });

  it('leaves a tool without execute alone', () => {
    expect(recordToolCalls({ db, tenantId }, tools).plain?.execute).toBeUndefined();
  });

  it('a recording failure never changes the answer', async () => {
    const broken: Db = {
      client: db.client,
      withTenant: () => Promise.reject(new Error('db down')),
    };
    expect(await call(recordToolCalls({ db: broken, tenantId }, tools), 'fine')).toEqual({
      ok: true,
    });
  });
});
