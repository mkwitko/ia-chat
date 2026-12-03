import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app.ts';
import { registerWahaWebhook } from './waha.ts';
import { registerWhatsappWebhook } from './whatsapp.ts';

/** Inbound WhatsApp: the Cloud API (E-09) and the WAHA gateway (E-09b), each when configured. */
export function registerWhatsappWebhooks(
  app: FastifyInstance,
  { env, enqueueInbound }: Pick<AppDeps, 'env' | 'enqueueInbound'>,
): void {
  if (!enqueueInbound) return;
  const { META_APP_SECRET: appSecret, META_VERIFY_TOKEN: verifyToken } = env;
  if (appSecret && verifyToken)
    registerWhatsappWebhook(app, { appSecret, verifyToken, enqueue: enqueueInbound });
  if (env.WAHA_WEBHOOK_SECRET)
    registerWahaWebhook(app, { secret: env.WAHA_WEBHOOK_SECRET, enqueue: enqueueInbound });
}
