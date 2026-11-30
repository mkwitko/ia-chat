// E-26 load test: a burst of signed WhatsApp webhooks from fake tenants against the real API code
// (Fastify on a local port, real Postgres, signature check, routing, raw storage). The queue is a
// counter, so no job reaches a worker and no model is ever called. Fictitious data only.
//   pnpm exec node --env-file=.env apps/api/scripts/load-webhooks.ts [tenants] [perTenant] [concurrency]
// The fake tenants (slug "load-*") stay in the dev database, marked cancelled and erased.
import { createHmac, randomUUID } from 'node:crypto';
import { createDb, TenantStatus } from '@app/db';
import { buildApp } from '../src/app.ts';
import { parseApiEnv } from '../src/env.ts';

const FIRST_ARG = 2;
const DEFAULT_TENANTS = 100;
const DEFAULT_PER_TENANT = 5;
const DEFAULT_CONCURRENCY = 50;
const APP_SECRET = 'segredo-de-carga-ficticio-0123456789';
const PATH = '/webhooks/whatsapp';
const PERCENTILE_P50 = 0.5;
const PERCENTILE_P95 = 0.95;
const PERCENTILE_P99 = 0.99;
const MS_PER_SECOND = 1000;
const HTTP_OK = 200;
const LOOPBACK = '127.0.0.1';
const PRECISION = 2;
const JSON_INDENT = 2;

const [tenantsArg, perArg, concArg] = process.argv.slice(FIRST_ARG);
const tenantCount = Number(tenantsArg ?? DEFAULT_TENANTS);
const perTenant = Number(perArg ?? DEFAULT_PER_TENANT);
const concurrency = Number(concArg ?? DEFAULT_CONCURRENCY);
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL (use --env-file=.env).');

const env = parseApiEnv({
  ...process.env,
  NODE_ENV: 'test',
  BETTER_AUTH_SECRET: 'load-secret-that-is-at-least-32-characters-long',
  BETTER_AUTH_URL: 'http://localhost:3000',
  WEB_ORIGIN: 'http://localhost:5173',
  META_APP_SECRET: APP_SECRET,
  META_VERIFY_TOKEN: 'token-de-carga',
});
const db = createDb(env.DATABASE_URL);
let queued = 0;
const app = buildApp({
  env,
  db,
  enqueueInbound: () => {
    queued += 1;
    return Promise.resolve();
  },
});

function body(phoneNumberId: string, seq: number): Buffer {
  const message = {
    from: '5541999990001',
    id: `wamid.LOAD.${randomUUID()}`,
    timestamp: '1798981200',
    type: 'text',
    text: { body: `mensagem fictícia ${String(seq)}` },
  };
  return Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba-carga',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '554133330000', phone_number_id: phoneNumberId },
                contacts: [{ profile: { name: 'Pessoa Fictícia' }, wa_id: '5541999990001' }],
                messages: [message],
              },
            },
          ],
        },
      ],
    }),
  );
}

async function seed(): Promise<{ accountId: string; tenantId: string }[]> {
  const accounts: { accountId: string; tenantId: string }[] = [];
  for (let index = 0; index < tenantCount; index += 1) {
    const accountId = `load-${randomUUID()}`;
    const tenant = await db.client.tenant.create({
      data: { name: 'Carga (fictício)', slug: `load-${randomUUID()}` },
    });
    const channel = await db.withTenant(tenant.id, (tx) =>
      tx.channel.create({
        data: { tenantId: tenant.id, kind: 'cloud_api', phoneNumberId: accountId },
      }),
    );
    await db.client.channelRoute.create({
      data: { accountId, tenantId: tenant.id, channelId: channel.id },
    });
    accounts.push({ accountId, tenantId: tenant.id });
  }
  return accounts;
}

const percentile = (sorted: number[], fraction: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0;

interface Job {
  id: string;
  n: number;
}
interface Run {
  latencies: number[];
  failures: number;
}

async function fire(baseUrl: string, jobs: Job[]): Promise<Run> {
  const run: Run = { latencies: [], failures: 0 };
  let next = 0;
  const worker = async () => {
    for (let index = next++; index < jobs.length; index = next++) {
      const job = jobs[index];
      if (!job) return;
      const payload = body(job.id, job.n);
      const signature = `sha256=${createHmac('sha256', APP_SECRET).update(payload).digest('hex')}`;
      const begin = performance.now();
      const response = await fetch(`${baseUrl}${PATH}`, {
        method: 'POST',
        body: payload,
        headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature },
      });
      run.latencies.push(performance.now() - begin);
      if (response.status !== HTTP_OK) run.failures += 1;
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return run;
}

async function main() {
  const accounts = await seed();
  const baseUrl = await app.listen({ port: 0, host: LOOPBACK });
  const jobs = accounts.flatMap(({ accountId: id }) =>
    Array.from({ length: perTenant }, (_, n) => ({ id, n })),
  );
  const started = performance.now();
  const { latencies, failures } = await fire(baseUrl, jobs);
  const seconds = (performance.now() - started) / MS_PER_SECOND;
  latencies.sort((a, b) => a - b);
  let stored = 0;
  for (const { tenantId } of accounts)
    stored += await db.withTenant(tenantId, (tx) => tx.inboundEvent.count());
  const report = {
    tenants: tenantCount,
    requests: jobs.length,
    concurrency,
    seconds: Number(seconds.toFixed(PRECISION)),
    requestsPerSecond: Number((jobs.length / seconds).toFixed(1)),
    p50Ms: Math.round(percentile(latencies, PERCENTILE_P50)),
    p95Ms: Math.round(percentile(latencies, PERCENTILE_P95)),
    p99Ms: Math.round(percentile(latencies, PERCENTILE_P99)),
    failures,
    queued,
    storedEvents: stored,
  };
  console.log(JSON.stringify(report, null, JSON_INDENT));
  if (failures > 0 || stored !== jobs.length || queued !== jobs.length) process.exitCode = 1;
}

try {
  await main();
} finally {
  // Close the fake tenants so the nightly jobs skip them (they hold only fictitious events).
  await db.client.tenant.updateMany({
    where: { slug: { startsWith: 'load-' } },
    data: { status: TenantStatus.cancelled, dataDeletedAt: new Date() },
  });
  await app.close();
}
