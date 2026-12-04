import { randomUUID } from 'node:crypto';
import { HANDOFF_LABEL } from '@app/agent';
import type { ChannelSend } from '@app/channels';
import { ControlReason, ConversationControl, TurnState } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// Approve mode: a draft whose turn called transferir_para_humano hands off when it goes out,
// like the auto mode does (lab batch 1, 04/12/2026).

const DRAFT_TEXT = 'Vou passar sua mensagem para o Dr. Exemplo, que responde por aqui.';
const send: ChannelSend = () => Promise.resolve({ providerMessageId: `wamid.out.${randomUUID()}` });
const reminders: string[] = [];

let ctx: TestContext;
let cookie: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    send,
    remindHandoff: ({ turnId }) => {
      reminders.push(turnId);
      return Promise.resolve();
    },
  });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
});
afterAll(() => ctx.app.close());

const handoffDraft = (conversationId: string) =>
  ctx.db.withTenant(tenantId, async (tx) => {
    const turn = await tx.turn.create({
      data: {
        tenantId,
        conversationId,
        version: 0,
        state: TurnState.draft,
        draftText: DRAFT_TEXT,
        handoff: true,
      },
    });
    return turn.id;
  });

const decide = (id: string, payload: object) =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/conversations/${id}/draft`,
    payload,
    headers: { cookie },
  });

const controlOf = (id: string) =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.conversation.findUniqueOrThrow({
      where: { id },
      select: { control: true, controlReason: true },
    }),
  );

describe('approving a draft that hands off', () => {
  it('says so on the card, sends, passes the conversation and queues the reminder', async () => {
    const id = await newConversation(ctx, tenantId);
    const turnId = await handoffDraft(id);
    const detail = await ctx.app.inject({
      method: 'GET',
      url: `/api/conversations/${id}`,
      headers: { cookie },
    });
    expect(detail.json()).toMatchObject({ draft: { turnId, action: HANDOFF_LABEL } });
    expect((await decide(id, { action: 'approve', turnId })).statusCode).toBe(200);
    expect(await controlOf(id)).toEqual({
      control: ConversationControl.human,
      controlReason: ControlReason.agentHandoff,
    });
    expect(reminders).toContain(turnId);
  });

  it('an edited send also hands off, without a reminder (the professional answered)', async () => {
    const id = await newConversation(ctx, tenantId);
    const turnId = await handoffDraft(id);
    const text = 'Oi, aqui é o Dr. Exemplo.';
    expect((await decide(id, { action: 'edit', turnId, text })).statusCode).toBe(200);
    expect((await controlOf(id)).control).toBe(ConversationControl.human);
    expect(reminders).not.toContain(turnId);
  });
});
