import { dbUsageStore, markedStore } from '@app/ai';
import { createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorCode, HttpStatus } from '../http.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import { SIMULATOR_USAGE_PREFIX } from '../simulator/simulator-routes.ts';
import { createTenant, signUpVerified, startTestApp, type TestContext } from '../test-support.ts';

// H-113 (owner, 07/12/2026): no AI before the setup fee. The simulator stands for every gated route.

const PATH = '/api/simulator';
const steps: Step[] = [{ text: 'Olá!' }, { text: 'Olá!' }, { text: 'Olá!' }];
const store = markedStore(
  dbUsageStore(createDb(process.env.DATABASE_URL ?? '')),
  SIMULATOR_USAGE_PREFIX,
);
let ctx: TestContext;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { simulatorGateway: fakeGateway(steps, store).gateway });
});
afterAll(() => ctx.app.close());

async function statusWith(data: { setupFee?: 'paid' | 'waived'; status?: 'active' }) {
  const cookie = await signUpVerified(ctx);
  const tenantId = await createTenant(ctx, cookie);
  await ctx.db.client.tenant.update({ where: { id: tenantId }, data });
  const response = await ctx.app.inject({
    method: 'POST',
    url: PATH,
    payload: { messages: [{ role: 'patient', text: 'oi' }] },
    headers: { cookie },
  });
  return { status: response.statusCode, body: response.json<{ error?: string }>() };
}

describe('AI gate', () => {
  it('blocks a tenant whose setup fee is still due', async () => {
    const result = await statusWith({});
    expect(result.status).toBe(HttpStatus.paymentRequired);
    expect(result.body.error).toBe(ErrorCode.setupFeeUnpaid);
  });

  it('opens once the first installment is paid', async () => {
    expect((await statusWith({ setupFee: 'paid' })).status).toBe(HttpStatus.ok);
  });

  it('opens when the fee is waived', async () => {
    expect((await statusWith({ setupFee: 'waived' })).status).toBe(HttpStatus.ok);
  });

  it('opens for an active (courtesy) tenant the operator opened', async () => {
    expect((await statusWith({ status: 'active' })).status).toBe(HttpStatus.ok);
  });
});
