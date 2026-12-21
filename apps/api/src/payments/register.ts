import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app.ts';
import { registerAccountRoutes } from './account-routes.ts';
import { registerChargeRoutes } from './charge-routes.ts';
import { paymentsSetup } from './setup.ts';
import { registerPatientPaymentsWebhook } from './webhook.ts';

/** H-210: the professional receives from the patient through their Asaas sub-account. */
export function registerPayments(app: FastifyInstance, deps: AppDeps): void {
  const setup = paymentsSetup(deps);
  registerAccountRoutes(app, setup);
  registerChargeRoutes(app, setup);
  registerPatientPaymentsWebhook(app, setup);
}
