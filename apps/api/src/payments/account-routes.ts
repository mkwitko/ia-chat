import {
  CompanyType,
  decryptToken,
  encryptToken,
  isValidDocument,
  normalizeDocument,
} from '@app/core';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { oneAtATime } from '../billing/one-at-a-time.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { AuditAction, audit } from '../setup/audit.ts';
import { notFound, parsed, tenantOf } from '../setup/guarded.ts';
import { hashToken, newWebhookToken, paymentsOff, type PaymentsSetup } from './setup.ts';

export const PAYMENTS_PATH = '/api/payments';
export const ACCOUNT_PATH = '/api/payments/account';
export const ONBOARDING_PATH = '/api/payments/onboarding';
export const PATIENT_WEBHOOK_PATH = '/webhooks/asaas/patient';
const ENTITY = 'payment_account';
const MAX_TEXT = 120;
const MAX_DOCUMENT_INPUT = 32;
const MAX_INCOME_CENTS = 100_000_000_00;
const DIGITS = /^\d{8}$/;
const PHONE_DIGITS = /^\d{10,11}$/;
const BIRTH = /^\d{4}-\d{2}-\d{2}$/;

const text = z.string().trim().min(1).max(MAX_TEXT);
const accountBody = z
  .object({
    name: text,
    email: z.email().max(MAX_TEXT),
    document: z.string().max(MAX_DOCUMENT_INPUT),
    birthDate: z.string().regex(BIRTH).optional(),
    companyType: z.enum(CompanyType).optional(),
    incomeCents: z.number().int().positive().max(MAX_INCOME_CENTS),
    mobilePhone: z.string().regex(PHONE_DIGITS),
    address: text,
    addressNumber: text,
    province: text,
    postalCode: z.string().regex(DIGITS),
  })
  .strict();

/** The CPF needs a birth date and the CNPJ a company type: Asaas refuses the account otherwise. */
const CPF_LENGTH = 11;
const needsMore = (body: z.infer<typeof accountBody>, digits: string) =>
  digits.length === CPF_LENGTH ? !body.birthDate : !body.companyType;

/** Spec 10, "Recebimentos" (H-210): the owner opens the Asaas sub-account and sees its status. */
export function registerAccountRoutes(app: FastifyInstance, setup: PaymentsSetup | null): void {
  app.get(PAYMENTS_PATH, { preHandler: requireTenant(Permission.customersRead) }, (request) =>
    readStatus(request, setup !== null),
  );
  const manage = { preHandler: requireTenant(Permission.billingManage) };
  app.post(
    ACCOUNT_PATH,
    manage,
    oneAtATime((request, reply) =>
      setup ? openAccount(request, reply, setup) : paymentsOff(reply),
    ),
  );
  app.get(ONBOARDING_PATH, manage, (request, reply) =>
    setup ? onboardingLink(request, reply, setup) : paymentsOff(reply),
  );
}

async function readStatus(request: FastifyRequest, enabled: boolean) {
  const tenant = tenantOf(request);
  const account = await tenant.withTenant((tx) => tx.paymentAccount.findFirst());
  return { enabled, status: account?.status ?? null };
}

async function openAccount(request: FastifyRequest, reply: FastifyReply, setup: PaymentsSetup) {
  const input = parsed(request, reply, accountBody);
  if (!input) return reply;
  const { tenant, body } = input;
  const { document, ...rest } = body;
  if (!isValidDocument(document) || needsMore(body, normalizeDocument(document)))
    return reply.code(HttpStatus.badRequest).send({ error: ErrorCode.invalidRequest });
  if (await tenant.withTenant((tx) => tx.paymentAccount.findFirst()))
    return reply.code(HttpStatus.conflict).send({ error: ErrorCode.paymentsAccountExists });
  const webhookToken = newWebhookToken();
  const webhookUrl = `${setup.apiOrigin}${PATIENT_WEBHOOK_PATH}/${tenant.tenantId}`;
  const created = await setup.client.createAccount({
    ...rest,
    cpfCnpj: normalizeDocument(document),
    webhookUrl,
    webhookToken,
  });
  const row = await tenant.withTenant(async (tx) => {
    const saved = await tx.paymentAccount.create({
      data: {
        tenantId: tenant.tenantId,
        asaasAccountId: created.id,
        walletId: created.walletId,
        apiKeyEnc: encryptToken(created.apiKey, setup.tokenKey),
        webhookTokenHash: hashToken(webhookToken),
      },
    });
    await audit(tx, tenant, { entity: ENTITY, entityId: saved.id, action: AuditAction.create });
    return saved;
  });
  return reply.code(HttpStatus.created).send({ status: row.status });
}

async function onboardingLink(request: FastifyRequest, reply: FastifyReply, setup: PaymentsSetup) {
  const tenant = tenantOf(request);
  const account = await tenant.withTenant((tx) => tx.paymentAccount.findFirst());
  if (!account) return notFound(reply);
  const url = await setup.client.onboardingUrl(decryptToken(account.apiKeyEnc, setup.tokenKey));
  return { url };
}
