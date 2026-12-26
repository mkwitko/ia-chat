import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  freshCpf,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-210: sub-account opening, charges and the sub-account webhook, against a fake Asaas.

const KEY = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
const SUB_KEY = 'sub-key-secret';
const HTTP_OK = 200;
const calls: { url: string; method: string; key: string; body: Record<string, unknown> }[] = [];
let paidPushes = 0;
let paymentSeq = 0;
const RUN = randomUUID();
const paymentId = (n: number) => `pay_${RUN}_${String(n)}`;

const fakeFetch: typeof fetch = (input, init) => {
  const url = input instanceof Request ? input.url : input.toString();
  const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
  const key = new Headers(init?.headers).get('access_token') ?? '';
  calls.push({ url, method: init?.method ?? 'GET', key, body });
  const reply = (json: object) => Promise.resolve(Response.json(json, { status: HTTP_OK }));
  if (url.endsWith('/accounts')) return reply({ id: 'acc_1', apiKey: SUB_KEY, walletId: 'w_1' });
  if (url.endsWith('/myAccount/documents'))
    return reply({ data: [{ onboardingUrl: 'https://asaas.test/onboarding' }] });
  if (url.endsWith('/customers')) return reply({ id: 'cus_1' });
  if (url.endsWith('/payments')) {
    paymentSeq += 1;
    return reply({
      id: paymentId(paymentSeq),
      status: 'PENDING',
      invoiceUrl: 'https://asaas.test/i/1',
    });
  }
  return reply({ deleted: true });
};

let ctx: TestContext;
let off: TestContext;
let cookie: string;
let tenantId: string;
let contactId: string;
let webhookToken = '';
const cpf = freshCpf();

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    paymentsFetch: fakeFetch,
    notifyPatientPaid: () => {
      paidPushes += 1;
      return Promise.resolve();
    },
    env: { ASAAS_API_KEY: 'parent-key', PAYMENTS_TOKEN_KEY: KEY },
  });
  off = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  contactId = await ctx.db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: {
        tenantId,
        name: 'Paciente Teste',
        phoneE164: '+5511999990001',
        phoneKey: '5511999990001',
      },
    });
    return contact.id;
  });
});
afterAll(async () => {
  await ctx.app.close();
  await off.app.close();
});

const call = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

const account = {
  name: 'Consultório Teste',
  email: 'dono@exemplo.test',
  document: cpf,
  birthDate: '1990-01-31',
  incomeCents: 500_000,
  mobilePhone: '11988887777',
  address: 'Rua Teste',
  addressNumber: '10',
  province: 'Centro',
  postalCode: '01001000',
};
const charge = () => ({
  contactId,
  amountCents: 18_000,
  description: 'Consulta',
  dueDate: '2027-02-10',
  patientDocument: freshCpf(),
});

async function webhook(event: object, token?: string) {
  return ctx.app.inject({
    method: 'POST',
    url: `/webhooks/asaas/patient/${tenantId}`,
    headers: { 'asaas-access-token': token ?? webhookToken },
    payload: event,
  });
}

describe('patient payments (H-210)', () => {
  it('answers 503 and reports the feature as off without the keys', async () => {
    const signed = await signUpVerified(off);
    await createTenant(off, signed);
    const response = await off.app.inject({
      method: 'POST',
      url: '/api/payments/account',
      headers: { cookie: signed },
      payload: account,
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: 'payments_off' });
  });

  it('opens the sub-account with a per-tenant webhook token, keeping the key encrypted', async () => {
    expect(
      (await call('POST', '/api/payments/account', { ...account, birthDate: undefined }))
        .statusCode,
    ).toBe(400);
    const response = await call('POST', '/api/payments/account', account);
    expect(response.statusCode).toBe(201);
    const sent = calls.find((c) => c.url.endsWith('/accounts'));
    const hook = (sent?.body.webhooks as { url: string; authToken: string }[])[0];
    expect(hook?.url).toContain(`/webhooks/asaas/patient/${tenantId}`);
    expect(hook?.authToken.length).toBeGreaterThanOrEqual(32);
    webhookToken = hook?.authToken ?? '';
    expect(sent?.key).toBe('parent-key');
    expect(sent?.body.incomeValue).toBe(5000);
    const row = await ctx.db.withTenant(tenantId, (tx) => tx.paymentAccount.findFirstOrThrow());
    expect(row.apiKeyEnc).not.toContain(SUB_KEY);
    expect(row.webhookTokenHash).not.toBe(webhookToken);
    expect((await call('POST', '/api/payments/account', account)).statusCode).toBe(409);
  });

  it('refuses to charge before the account is approved', async () => {
    const response = await call('POST', '/api/payments/charges', charge());
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'payments_not_ready' });
  });

  it('returns the onboarding link using the sub-account key', async () => {
    const response = await call('GET', '/api/payments/onboarding');
    expect(response.json()).toEqual({ url: 'https://asaas.test/onboarding' });
    expect(calls.at(-1)?.key).toBe(SUB_KEY);
  });

  it('moves the status only with Asaas events, and rejects a wrong token', async () => {
    const approve = {
      id: `evt_${tenantId}_acc`,
      event: 'ACCOUNT_STATUS_GENERAL_APPROVAL_APPROVED',
    };
    expect((await webhook(approve, 'x'.repeat(40))).statusCode).toBe(401);
    expect((await call('GET', '/api/payments')).json()).toMatchObject({
      status: 'awaiting_documents',
    });
    expect((await webhook(approve)).statusCode).toBe(HTTP_OK);
    expect((await call('GET', '/api/payments')).json()).toMatchObject({ status: 'approved' });
  });

  it('creates a charge (Asaas customer once, CPF never stored) and lists it', async () => {
    const first = await call('POST', '/api/payments/charges', charge());
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ status: 'pending', invoiceUrl: 'https://asaas.test/i/1' });
    const sent = calls.filter((c) => c.url.endsWith('/payments')).at(-1);
    expect(sent?.body).toMatchObject({
      billingType: 'UNDEFINED',
      value: 180,
      dueDate: '2027-02-10',
    });
    expect(sent?.key).toBe(SUB_KEY);
    const list = (await call('GET', `/api/payments/charges?contactId=${contactId}`)).json<{
      charges: unknown[];
    }>();
    expect(list.charges).toHaveLength(1);
    expect(await ctx.db.withTenant(tenantId, (tx) => tx.paymentCustomer.count())).toBe(1);
  });

  it('marks paid once, by the Asaas event only, and pushes once', async () => {
    const paid = (id: string) => ({
      id: `${tenantId}_${id}`,
      event: 'PAYMENT_RECEIVED',
      payment: { id: paymentId(1) },
    });
    expect((await webhook(paid('evt_p1'))).statusCode).toBe(HTTP_OK);
    expect((await webhook(paid('evt_p1'))).statusCode).toBe(HTTP_OK);
    expect((await webhook(paid('evt_p2'))).statusCode).toBe(HTTP_OK);
    const row = await ctx.db.withTenant(tenantId, (tx) =>
      tx.patientCharge.findFirstOrThrow({ where: { asaasPaymentId: paymentId(1) } }),
    );
    expect(row.status).toBe('paid');
    expect(row.paidAt).not.toBeNull();
    expect(paidPushes).toBe(1);
    expect((await call('DELETE', `/api/payments/charges/${row.id}`)).statusCode).toBe(409);
  });

  it('cancels a pending charge at Asaas', async () => {
    const created = (await call('POST', '/api/payments/charges', charge())).json<{ id: string }>();
    const response = await call('DELETE', `/api/payments/charges/${created.id}`);
    expect(response.statusCode).toBe(HTTP_OK);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', key: SUB_KEY });
    expect(calls.at(-1)?.url).toContain(`/payments/${paymentId(2)}`);
  });

  it('a double click charges once; another description is another charge', async () => {
    const before = calls.filter((c) => c.url.endsWith('/payments')).length;
    const twice = { ...charge(), description: 'Clique duplo' };
    const answers = await Promise.all([
      call('POST', '/api/payments/charges', twice),
      call('POST', '/api/payments/charges', twice),
    ]);
    const ids = answers.map((answer) => answer.json<{ id: string }>().id);
    expect(ids[0]).toBe(ids[1]);
    await call('POST', '/api/payments/charges', { ...twice, description: 'Outra' });
    expect(calls.filter((c) => c.url.endsWith('/payments'))).toHaveLength(before + 2);
  });

  it('a charge that could not be saved is cancelled at Asaas', async () => {
    const bad = { ...charge(), description: 'Sem salvar', appointmentId: randomUUID() };
    expect((await call('POST', '/api/payments/charges', bad)).statusCode).toBeGreaterThan(399);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', key: SUB_KEY });
  });

  it('acknowledges an unreadable body', async () => {
    expect((await webhook({ nope: true })).statusCode).toBe(HTTP_OK);
  });
});
