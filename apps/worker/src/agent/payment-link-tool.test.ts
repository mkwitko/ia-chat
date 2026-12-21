import { randomUUID } from 'node:crypto';
import { ToolName } from '@app/agent';
import { encryptToken, PaymentAccountState } from '@app/core';
import { recordCharge } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { paymentLinkConfig } from './payment-link-tool.ts';
import {
  fakeAsaas,
  FAKE_INVOICE,
  FAKE_PAYMENT_LINK,
  masked,
  PAYMENTS_KEY,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// H-210 (E): enviar_link_pagamento. Offered only with an approved account; the price is the
// catalog's; the state comes from our database. Fictitious data, fake Asaas, scripted model.

const NOW = new Date('2027-01-04T12:00:00Z');
const START = new Date('2027-01-06T13:00:00Z');
const END = new Date('2027-01-06T14:00:00Z');
const CUSTOMER = 'cus_ficticio';

afterAll(() => db.client.$disconnect());

async function account(tenantId: string, status: PaymentAccountState) {
  await db.withTenant(tenantId, (tx) =>
    tx.paymentAccount.create({
      data: {
        tenantId,
        asaasAccountId: 'acc',
        walletId: 'wal',
        apiKeyEnc: encryptToken('chave-ficticia', PAYMENTS_KEY),
        webhookTokenHash: 'hash',
        status,
      },
    }),
  );
}

async function withAppointment(base: ToolBase, { customer }: { customer: boolean }) {
  const { tenantId, contactId } = base;
  return db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.findFirstOrThrow();
    if (customer)
      await tx.paymentCustomer.create({
        data: { tenantId, contactId, asaasCustomerId: CUSTOMER },
      });
    return tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt: START,
        endsAt: END,
      },
    });
  });
}

const send = (base: ToolBase, input: object = {}) =>
  runTool(base, { name: ToolName.paymentLink, input }, { now: NOW });

describe('offered only with an approved account (H-210 E)', () => {
  const setup = { client: fakeAsaas().client, tokenKey: PAYMENTS_KEY };
  const cases = [
    [PaymentAccountState.awaitingDocuments, false],
    [PaymentAccountState.inReview, false],
    [PaymentAccountState.rejected, false],
    [PaymentAccountState.approved, true],
  ] as const;

  it.each(cases)('account %s: offered %s', async (status, offered) => {
    const { tenantId } = await toolTenant(db);
    await account(tenantId, status);
    expect(Boolean(await paymentLinkConfig(db, { tenantId, setup }))).toBe(offered);
  });

  it('is off without an account, and without the payments setup', async () => {
    const { tenantId } = await toolTenant(db);
    expect(await paymentLinkConfig(db, { tenantId, setup })).toBeUndefined();
    await account(tenantId, PaymentAccountState.approved);
    expect(await paymentLinkConfig(db, { tenantId, setup: undefined })).toBeUndefined();
  });
});

describe('enviar_link_pagamento', () => {
  it('returns the pending charge link, with the amount and due date from our records', async () => {
    const base = await toolTenant(db);
    const { tenantId, contactId } = base;
    await db.withTenant(tenantId, (tx) =>
      recordCharge(tx, {
        tenantId,
        contactId,
        appointmentId: null,
        asaasPaymentId: `pay_${randomUUID()}`,
        amountCents: 25_000,
        description: 'Sessão',
        dueDate: '2027-01-08',
        invoiceUrl: FAKE_INVOICE,
        createdBy: null,
      }),
    );
    const asaas = fakeAsaas();
    const out = await send({
      ...base,
      paymentLink: { ...FAKE_PAYMENT_LINK, client: asaas.client },
    });
    expect(masked(out)).toMatchObject({
      link_pagamento: FAKE_INVOICE,
      valor_centavos: 25_000,
      vencimento: '08/01/2027',
      situacao: 'pendente',
    });
    expect(asaas.created).toEqual([]);
  });

  it('creates the charge for the upcoming appointment at the catalog price, once', async () => {
    const base = await toolTenant(db);
    await withAppointment(base, { customer: true });
    const asaas = fakeAsaas();
    const scope = { ...base, paymentLink: { ...FAKE_PAYMENT_LINK, client: asaas.client } };
    const first = await send(scope);
    expect(first).toMatchObject({ link_pagamento: FAKE_INVOICE, valor_centavos: 18_000 });
    expect(asaas.created).toMatchObject([
      { customerId: CUSTOMER, cents: 18_000, dueDate: '2027-01-07', reference: base.contactId },
    ]);
    const again = await send(scope);
    expect(again.link_pagamento).toBe(FAKE_INVOICE);
    expect(asaas.created).toHaveLength(1);
    const rows = await db.withTenant(base.tenantId, (tx) => tx.patientCharge.count());
    expect(rows).toBe(1);
  });

  it('without an Asaas customer there is no link and nothing is created', async () => {
    const base = await toolTenant(db);
    await withAppointment(base, { customer: false });
    const asaas = fakeAsaas();
    const out = await send({
      ...base,
      paymentLink: { ...FAKE_PAYMENT_LINK, client: asaas.client },
    });
    expect(out).toMatchObject({ sem_link: true });
    expect(out).not.toHaveProperty('link_pagamento');
    expect(asaas.created).toEqual([]);
  });

  it('a paid charge is reported as paid, with no new link', async () => {
    const base = await toolTenant(db);
    const appointment = await withAppointment(base, { customer: true });
    const { tenantId, contactId } = base;
    await db.withTenant(tenantId, async (tx) => {
      const saved = await recordCharge(tx, {
        tenantId,
        contactId,
        appointmentId: appointment.id,
        asaasPaymentId: `pay_${randomUUID()}`,
        amountCents: 18_000,
        description: 'Sessão',
        dueDate: '2027-01-02',
        invoiceUrl: FAKE_INVOICE,
        createdBy: null,
      });
      await tx.patientCharge.update({ where: { id: saved.id }, data: { status: 'paid' } });
    });
    const out = await send(base);
    expect(out).toMatchObject({ sem_link: true, situacao: 'paga' });
  });
});

describe('the reply and the output check (H-210 E)', () => {
  it('refuses a payment link the model wrote itself', async () => {
    const scope = await conversation({ answered: true });
    await account(scope.tenantId, PaymentAccountState.approved);
    const made = 'Pague aqui: https://www.asaas.com/i/inventado123';
    const fake = scripted([{ text: made }, { text: made }]);
    const setup = { client: fakeAsaas().client, tokenKey: PAYMENTS_KEY };
    const reply = await agentWith(fake.model, { judge: { clinical: 0 }, payments: setup })(
      turnOf(scope, ['pode mandar o link para pagar?']),
    );
    expect(reply?.text).not.toContain('inventado');
    expect(reply?.handoff).toBe(true);
  });

  it('offers the tool to the model only when the account is approved', async () => {
    const off = await conversation({ answered: true });
    await account(off.tenantId, PaymentAccountState.inReview);
    const on = await conversation({ answered: true });
    await account(on.tenantId, PaymentAccountState.approved);
    const setup = { client: fakeAsaas().client, tokenKey: PAYMENTS_KEY };
    const seen = async (scope: typeof on) => {
      const fake = scripted([{ text: 'Oi!' }]);
      await agentWith(fake.model, { judge: { clinical: 0 }, payments: setup })(
        turnOf(scope, ['oi']),
      );
      return fake.toolNames.flat();
    };
    expect(await seen(off)).not.toContain(ToolName.paymentLink);
    expect(await seen(on)).toContain(ToolName.paymentLink);
  });
});
