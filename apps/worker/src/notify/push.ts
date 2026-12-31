import type { Db } from '@app/db';
import * as z from 'zod';
import type { Fallback } from './email-fallback.ts';
import { isMuted } from './muted.ts';
import { buildNotice, type Notice, type NotifyReason } from './reasons.ts';

// The push service says the browser unsubscribed: the stored subscription is dead.
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;
const GONE_STATUSES: ReadonlySet<number> = new Set([HTTP_NOT_FOUND, HTTP_GONE]);
const PUSH_TIMEOUT_MS = 10_000;
const TTL_SECONDS = 3600;
const URGENT_TTL_SECONDS = 86_400;
const NO_KEYS = 'push keys not configured: the professional was not notified';
const PUSH_FAILED = 'push delivery failed';
const NOTIFIED = 'professional notified';
const FALLBACK_FAILED = 'the notice could not be e-mailed either';
const MUTED = 'notice turned off by the professional';
const NOBODY = 'no device received the notice';

/** Optional in development: without the keys a notice is only logged (ids, never content). */
export const pushEnvSchema = z.object({
  PUSH_VAPID_PUBLIC_KEY: z.string().min(1).optional(),
  PUSH_VAPID_PRIVATE_KEY: z.string().min(1).optional(),
  /** VAPID contact: a mailto: or https: URL. */
  PUSH_SUBJECT: z.string().min(1).optional(),
});

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushOptions {
  vapidDetails: { subject: string; publicKey: string; privateKey: string };
  TTL: number;
  urgency: 'high' | 'normal';
  /** Milliseconds: a silent push service never holds the job. */
  timeout: number;
}

/** web-push's sendNotification, injectable so tests never touch the network. */
export type SendPush = (target: PushTarget, payload: string, options: PushOptions) => Promise<void>;

export interface Logger {
  warn: (fields: object, message: string) => void;
  info: (fields: object, message: string) => void;
}

export type Notifier = (input: {
  tenantId: string;
  conversationId: string;
  reason: NotifyReason;
  /** What still has to be told when the professional turned `reason` off (H-303). */
  ifMuted?: NotifyReason | undefined;
}) => Promise<void>;

export interface NotifierDeps {
  db: Db;
  /** null: keys not configured. */
  vapid: VapidConfig | null;
  send: SendPush;
  log: Logger;
  /** H-249: who is told when no device got the notice. */
  fallback?: Fallback | undefined;
}

export function vapidFrom(env: z.infer<typeof pushEnvSchema>): VapidConfig | null {
  const { PUSH_VAPID_PUBLIC_KEY: publicKey, PUSH_VAPID_PRIVATE_KEY: privateKey } = env;
  if (!publicKey || !privateKey || !env.PUSH_SUBJECT) return null;
  return { publicKey, privateKey, subject: env.PUSH_SUBJECT };
}

/** Ids, counts and the reason, for the log. */
interface Fields {
  reason: string;
  [key: string]: unknown;
}

export type Deliver = (tenantId: string, notice: Notice, fields: Fields) => Promise<void>;

/** Sends one notice to every browser the tenant's users subscribed; nobody reached: the fallback. */
export function createDelivery(deps: NotifierDeps): Deliver {
  const { log, fallback } = deps;
  return async (tenantId, notice, fields) => {
    const reached = deps.vapid ? await pushAll(deps, deps.vapid, { tenantId, notice, fields }) : 0;
    if (reached > 0) {
      log.info({ tenantId, ...fields, devices: reached }, NOTIFIED);
      return;
    }
    log.warn({ tenantId, ...fields }, deps.vapid ? NOBODY : NO_KEYS);
    await fallback?.(tenantId, notice, fields.reason).catch((error: unknown) => {
      log.warn({ tenantId, ...fields, err: error }, FALLBACK_FAILED);
    });
  };
}

interface Push {
  tenantId: string;
  notice: Notice;
  fields: Fields;
}

/** How many devices took the notice; dead subscriptions are dropped. */
async function pushAll(
  { db, send, log }: NotifierDeps,
  vapidDetails: VapidConfig,
  { tenantId, notice, fields }: Push,
): Promise<number> {
  const payload = JSON.stringify(notice);
  const options: PushOptions = {
    vapidDetails,
    TTL: notice.urgent ? URGENT_TTL_SECONDS : TTL_SECONDS,
    urgency: notice.urgent ? 'high' : 'normal',
    timeout: PUSH_TIMEOUT_MS,
  };
  const subscriptions = await db.withTenant(tenantId, (tx) => tx.pushSubscription.findMany());
  const results = await Promise.all(
    subscriptions.map(async ({ id, endpoint, p256dh, auth }) => {
      const failure = await send({ endpoint, keys: { p256dh, auth } }, payload, options).then(
        () => null,
        (error: unknown) => error,
      );
      if (failure !== null && !isGone(failure)) log.warn({ tenantId, ...fields }, PUSH_FAILED);
      return { id, failure };
    }),
  );
  const gone = results.filter(({ failure }) => isGone(failure)).map(({ id }) => id);
  if (gone.length > 0)
    await db.withTenant(tenantId, (tx) =>
      tx.pushSubscription.deleteMany({ where: { id: { in: gone } } }),
    );
  return results.filter(({ failure }) => failure === null).length;
}

export function createNotifier(deps: NotifierDeps): Notifier {
  const deliver = createDelivery(deps);
  return async ({ tenantId, conversationId, reason: wanted, ifMuted }) => {
    const reason = (await isMuted(deps.db, tenantId, wanted)) ? ifMuted : wanted;
    if (reason)
      await deliver(tenantId, buildNotice(reason, conversationId), { conversationId, reason });
    else deps.log.info({ tenantId, conversationId, reason: wanted }, MUTED);
  };
}

const failureSchema = z.object({ statusCode: z.number() });

function isGone(error: unknown): boolean {
  const failure = failureSchema.safeParse(error);
  return failure.success && GONE_STATUSES.has(failure.data.statusCode);
}
