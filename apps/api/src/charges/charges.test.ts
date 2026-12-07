import { randomUUID } from 'node:crypto';
import type { ChannelSend } from '@app/channels';
import { Plan } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  newConversation,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';
import { CHARGES_PATH } from './charge-routes.ts';

// H-107: charge a session or package with the deposit's Pix key; only "Recebi" marks it paid.
// Fictitious data.

const SESSION_CENTS = 18_000;
const PACKAGE_CENTS = 80_000;
const sent: string[] = [];
const send: ChannelSend = (_tx, { text }) => {
  sent.push(text);
  return Promise.resolve({ providerMessageId: `wamid.out.${randomUUID()}` });
};

let ctx: TestContext;
let owner: string;
let stranger: string;
let tenantId: string;
let serviceId: string;
let contactId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { send });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  stranger = await signUpVerified(ctx);
  const strangerTenant = await createTenant(ctx, stranger);
  await ctx.db.client.tenant.updateMany({
    where: { id: { in: [tenantId, strangerTenant] } },
    data: { plan: Plan.pro },
  });
  const conversationId = await newConversation(ctx, tenantId);
  ({ serviceId, contactId } = await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.tenant.update({
      where: { id: tenantId },
      data: {
        businessProfile: {
          packages: [{ name: 'Pacote 4 sessões', priceCents: PACKAGE_CENTS, sessions: 4 }],
        },
      },
    });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: SESSION_CENTS },
    });
    const conversation = await tx.conversation.findUniqueOrThrow({ where: { id: conversationId } });
    return { serviceId: service.id, contactId: conversation.contactId };
  }));
});
afterAll(() => ctx.app.close());

const post = (url: string, payload: object = {}, cookie = owner) =>
  ctx.app.inject({ method: 'POST', url, payload, headers: { cookie } });
const charge = (payload: object, cookie = owner) =>
  post(`/api/customers/${contactId}/charges`, payload, cookie);
const saveKey = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.depositSettings.create({
      data: {
        tenantId,
        pixKey: '+5511999990000',
        receiverName: 'Clinica Exemplo',
        city: 'Sao Paulo',
      },
    }),
  );

describe('session charge', () => {
  it('needs the Pix key first, and the price comes from the service', async () => {
    const early = await charge({ kind: 'session', serviceId });
    expect(early.statusCode).toBe(409);
    expect(early.json<{ error: string }>().error).toBe('pix_key_missing');
    await saveKey();
    const made = await charge({ kind: 'session', serviceId });
    expect(made.statusCode).toBe(200);
    const body = made.json<{ id: string; text: string; code: string }>();
    expect(body.code).toContain('br.gov.bcb.pix');
    expect(body.code).toContain('180.00');
    expect(body.text).toContain('R$ 180,00');
  });

  it('sends the sentence and then the code to the conversation, once per tap', async () => {
    const listed = await ctx.app.inject({
      method: 'GET',
      url: CHARGES_PATH,
      headers: { cookie: owner },
    });
    const [first] = listed.json<{ id: string }[]>();
    const reply = await post(`${CHARGES_PATH}/${first?.id ?? ''}/send`);
    expect(reply.statusCode).toBe(200);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toContain('br.gov.bcb.pix');
  });

  it('"Recebi" pays it, undo brings it back, and another tenant cannot touch it', async () => {
    const listed = await ctx.app.inject({
      method: 'GET',
      url: CHARGES_PATH,
      headers: { cookie: owner },
    });
    const id = listed.json<{ id: string }[]>()[0]?.id ?? '';
    expect((await post(`${CHARGES_PATH}/${id}/confirm`, {}, stranger)).statusCode).toBe(404);
    expect((await post(`${CHARGES_PATH}/${id}/confirm`)).statusCode).toBe(200);
    expect(
      (
        await ctx.app.inject({ method: 'GET', url: CHARGES_PATH, headers: { cookie: owner } })
      ).json(),
    ).toEqual([]);
    expect((await post(`${CHARGES_PATH}/${id}/undo`)).statusCode).toBe(200);
    expect((await post(`${CHARGES_PATH}/${id}/cancel`)).statusCode).toBe(200);
  });
});

describe('package charge', () => {
  it('a paid package charge creates the client package; unknown packages are refused', async () => {
    expect((await charge({ kind: 'package', name: 'Outro' })).statusCode).toBe(409);
    const made = await charge({ kind: 'package', name: 'Pacote 4 sessões' });
    const { id } = made.json<{ id: string }>();
    await post(`${CHARGES_PATH}/${id}/confirm`);
    const packages = await ctx.db.withTenant(tenantId, (tx) =>
      tx.clientPackage.findMany({ where: { contactId } }),
    );
    expect(packages).toMatchObject([{ sessions: 4, priceCents: PACKAGE_CENTS, paid: true }]);
    await post(`${CHARGES_PATH}/${id}/undo`);
    expect(
      await ctx.db.withTenant(tenantId, (tx) => tx.clientPackage.count({ where: { contactId } })),
    ).toBe(0);
  });
});
