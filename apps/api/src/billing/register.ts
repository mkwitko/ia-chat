import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app.ts';
import { registerPayments } from '../payments/register.ts';
import { registerBillingRoutes } from './billing-routes.ts';
import { registerBillingWebhook } from './webhook.ts';

/** Our subscription (Asaas, E-25) and the professional's own receipts (sub-accounts, H-210). */
export function registerMoney(app: FastifyInstance, deps: AppDeps): void {
  registerBillingWebhook(app, deps.env.ASAAS_WEBHOOK_TOKEN);
  registerBillingRoutes(app, deps.billing);
  registerPayments(app, deps);
}
