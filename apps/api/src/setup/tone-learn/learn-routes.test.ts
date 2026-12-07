import type { AiGateway } from '@app/ai';
import { JudgeKind } from '@app/ai';
import { MessageAuthor, MessageDirection, MessageStatus, MessageType } from '@app/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createTenant,
  grantAi,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../../test-support.ts';
import { LEARN_PATH } from './learn-routes.ts';

// H-70: the route with a fake gateway. Only the professional's messages reach the model, with
// names and data replaced; the proposal is returned and nothing is saved.

const PROPOSAL = {
  summary: 'Você escreve de forma leve.',
  formality: 'informal',
  emoji: 'sometimes',
  length: 'short',
  examples: ['Oi [nome], combinado!'],
};
const extract = vi.fn().mockResolvedValue(PROPOSAL);
const judge = vi.fn().mockResolvedValue({ health: { kind: JudgeKind.noul, probability: 0 } });
const gateway = { extract, judge } as unknown as AiGateway;

const OWNER_LINES = [
  'Oi Paciente, tudo bem? Combinado!',
  'Fico no aguardo, qualquer coisa me avisa.',
  'Bom dia! Posso te ajudar com o horário?',
  'Perfeito, te espero dia 12 às 15h então.',
  'Obrigado pelo retorno, até logo!',
];
const PATIENT_LINE = 'Mensagem secreta do paciente que nunca vai ao modelo';

let ctx: TestContext;
let cookie: string;
let conversationId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { simulatorGateway: gateway });
  cookie = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
  conversationId = await newConversation(ctx, tenantId);
  await ctx.db.withTenant(tenantId, async (tx) => {
    const { channelId } = await tx.conversation.findUniqueOrThrow({
      where: { id: conversationId },
    });
    const base = { tenantId, channelId, conversationId, type: MessageType.text };
    await tx.message.create({
      data: {
        ...base,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        text: PATIENT_LINE,
        status: MessageStatus.received,
      },
    });
    await tx.message.createMany({
      data: OWNER_LINES.map((text) => ({
        ...base,
        direction: MessageDirection.outbound,
        author: MessageAuthor.human,
        text,
        status: MessageStatus.sent,
      })),
    });
  });
});
afterAll(() => ctx.app.close());

const learn = (payload: object) =>
  ctx.app.inject({ method: 'POST', url: LEARN_PATH, payload, headers: { cookie } });

describe('POST /api/tone/learn', () => {
  it('sends only the owner messages, anonymized, and returns the proposal', async () => {
    const response = await learn({ conversationIds: [conversationId] });
    expect(response.statusCode).toBe(200);
    const { proposal, used } = response.json<{ proposal: { examples: string[] }; used: number }>();
    expect(used).toBe(OWNER_LINES.length);
    expect(proposal.examples).toEqual(PROPOSAL.examples);
    const input = (extract.mock.calls.at(-1)?.[0] as { input: string }).input;
    expect(input).not.toContain(PATIENT_LINE);
    expect(input).not.toContain('Paciente');
    expect(input).toContain('Oi [nome], tudo bem?');
    expect(input).toContain('te espero [data] às [hora]');
  });

  it('accepts pasted messages and rejects an empty request or a malformed id', async () => {
    const pasted = OWNER_LINES.map((line) => `${line} Pelo WhatsApp.`);
    expect((await learn({ pasted })).statusCode).toBe(200);
    expect((await learn({})).statusCode).toBe(400);
    expect((await learn({ conversationIds: ['x'] })).statusCode).toBe(400);
  });

  it('needs a signed-in member of the tenant', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: LEARN_PATH,
      payload: { pasted: ['Oi, tudo bem?'] },
    });
    expect(response.statusCode).toBeGreaterThanOrEqual(401);
  });
});
