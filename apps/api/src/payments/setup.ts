import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { PatientPaymentsClient } from '@app/core';
import type { FastifyReply } from 'fastify';
import type { AppDeps } from '../app.ts';
import { ErrorCode, HttpStatus } from '../http.ts';

/** H-210: sub-account payments. Null while ASAAS_API_KEY or PAYMENTS_TOKEN_KEY is missing. */
export interface PaymentsSetup {
  client: PatientPaymentsClient;
  tokenKey: string;
  /** Public base URL of this API: where Asaas sends the webhooks. */
  apiOrigin: string;
  /** Called after a charge is marked paid (push to the professional). */
  notifyPaid?: ((tenantId: string) => Promise<void>) | undefined;
}

const TRAILING_SLASH = /\/$/;
const TOKEN_BYTES = 32;
const HASH = 'sha256';
const HEX = 'hex';
const ENCODING = 'base64url';

export function paymentsSetup(deps: AppDeps): PaymentsSetup | null {
  const { env } = deps;
  const { ASAAS_API_KEY: apiKey, PAYMENTS_TOKEN_KEY: tokenKey } = env;
  if (!apiKey || !tokenKey) return null;
  const client = new PatientPaymentsClient({
    apiKey,
    baseUrl: env.ASAAS_BASE_URL,
    ...(deps.paymentsFetch ? { fetch: deps.paymentsFetch } : {}),
  });
  const apiOrigin = env.BETTER_AUTH_URL.replace(TRAILING_SLASH, '');
  return { client, tokenKey, apiOrigin, notifyPaid: deps.notifyPatientPaid };
}

export const newWebhookToken = () => randomBytes(TOKEN_BYTES).toString(ENCODING);
export const hashToken = (token: string) => createHash(HASH).update(token).digest(HEX);

export function tokenMatchesHash(sent: unknown, expectedHash: string): boolean {
  // eslint-disable-next-line no-restricted-syntax -- headers are string | string[] | undefined
  if (typeof sent !== 'string') return false;
  const a = Buffer.from(hashToken(sent));
  const b = Buffer.from(expectedHash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const paymentsOff = (reply: FastifyReply) =>
  reply.code(HttpStatus.unavailable).send({ error: ErrorCode.paymentsOff });
