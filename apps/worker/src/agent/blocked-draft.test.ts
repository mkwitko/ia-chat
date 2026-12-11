import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BlockedDraft } from '@app/agent';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// H-197: the lab sees the text of a draft the checks blocked; production never does.

const HOOK = 'onBlockedDraft';
const AGENT_DIR = new URL('.', import.meta.url).pathname;
const MAY_MENTION_HOOK = new Set(['respond.ts', 'agent-fixtures.ts', 'blocked-draft.test.ts']);

afterAll(() => db.client.$disconnect());

describe('onBlockedDraft (H-197)', () => {
  it('gets the text and the violations of each blocked attempt', async () => {
    const scope = await conversation();
    const seen: BlockedDraft[] = [];
    const fake = scripted([{ text: 'Custa R$ 99,00.' }, { text: 'Sai por R$ 99,00.' }]);
    const agent = agentWith(fake.model, { onBlockedDraft: (draft) => seen.push(draft) });
    await agent(turnOf(scope, ['oi']));
    expect(seen.map((draft) => [draft.attempt, draft.text])).toEqual([
      [1, 'Custa R$ 99,00.'],
      [2, 'Sai por R$ 99,00.'],
    ]);
    expect(seen[0]?.violations.length).toBeGreaterThan(0);
  });

  it('is not called when the draft passes', async () => {
    const scope = await conversation();
    const seen: BlockedDraft[] = [];
    const fake = scripted([{ text: 'Oi! Como posso ajudar?' }]);
    const agent = agentWith(fake.model, { onBlockedDraft: (draft) => seen.push(draft) });
    await agent(turnOf(scope, ['oi']));
    expect(seen).toEqual([]);
  });

  it('is not set by the production wiring (only the lab passes it)', () => {
    const sources = readdirSync(AGENT_DIR).filter((file) => file.endsWith('.ts'));
    const users = sources.filter((file) =>
      readFileSync(join(AGENT_DIR, file), 'utf8').includes(HOOK),
    );
    expect(users.filter((file) => !MAY_MENTION_HOOK.has(file))).toEqual([]);
  });
});
