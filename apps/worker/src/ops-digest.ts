import type { EmailSender } from '@app/core';
import { OPERATOR_DIGEST_QUEUE, type Db } from '@app/db';
import { AlertEvent } from '@app/observability';
import type { PgBoss } from 'pg-boss';
import { operatorEmailsOf } from './report/wiring.ts';

// H-249: Sentry groups alerts by kind, so the second dead letter or failed delivery lands on an
// open issue and tells nobody; and nobody saw the access requests from the site. Every hour with
// something new, the operators get one e-mail. Ids, codes and counts only, never message content.

const EVERY_HOUR = '5 * * * *';
/** Marker in `ops_events`: the next digest starts where the last one that was sent stopped. */
export const DIGEST_SENT = 'operator_digest_sent';
const FIRST_WINDOW_MS = 86_400_000;
/** Each deploy restarts Postgres and raises hundreds: counted in the e-mail, never its reason. */
const NOISY = new Set<string>([AlertEvent.queueError]);

interface Deps {
  db: Db;
  email: EmailSender;
  recipients: readonly string[];
  panelUrl: string;
  now: Date;
}

async function windowStart(db: Db, now: Date): Promise<Date> {
  const last = await db.client.opsEvent.findFirst({
    where: { event: DIGEST_SENT, createdAt: { lte: now } },
    orderBy: { createdAt: 'desc' },
  });
  const oldest = new Date(now.getTime() - FIRST_WINDOW_MS);
  return last && last.createdAt > oldest ? last.createdAt : oldest;
}

/** True when an e-mail went out. */
export async function sendOperatorDigest(deps: Deps): Promise<boolean> {
  const { db, now, recipients } = deps;
  if (recipients.length === 0) return false;
  const createdAt = { gt: await windowStart(db, now), lte: now };
  const alerts = await db.client.opsEvent.groupBy({
    by: ['event', 'queue', 'code'],
    where: { createdAt, event: { not: DIGEST_SENT } },
    _count: true,
    orderBy: { event: 'asc' },
  });
  const requests = await db.client.waitlistEntry.count({ where: { createdAt } });
  if (requests === 0 && alerts.every(({ event }) => NOISY.has(event))) return false;
  const lines = alerts.map(({ event, queue, code, _count: times }) =>
    [`${String(times)}x ${event}`, queue, code].filter(Boolean).join(' · '),
  );
  const text = digestText({ requests, lines, panelUrl: deps.panelUrl });
  for (const to of recipients) await deps.email.send({ to, ...text });
  await db.client.opsEvent.create({ data: { event: DIGEST_SENT, createdAt: now } });
  return true;
}

function digestText(facts: { requests: number; lines: string[]; panelUrl: string }) {
  const { requests, lines, panelUrl } = facts;
  const parts = [
    requests > 0 && `Pedidos de acesso novos no site: ${String(requests)}`,
    lines.length > 0 && `Alertas:\n${lines.join('\n')}`,
    `Detalhes no painel do operador: ${panelUrl}/operador`,
  ];
  const subject = `Operação: ${String(lines.length)} tipo(s) de alerta, ${String(requests)} pedido(s) de acesso`;
  return { subject, text: parts.filter(Boolean).join('\n\n') };
}

export async function startOperatorDigest(
  wiring: Pick<Deps, 'db' | 'email' | 'panelUrl'> & { boss: PgBoss; source: NodeJS.ProcessEnv },
): Promise<void> {
  const { boss, source, ...deps } = wiring;
  const recipients = operatorEmailsOf(source);
  await boss.schedule(OPERATOR_DIGEST_QUEUE.name, EVERY_HOUR);
  await boss.work(OPERATOR_DIGEST_QUEUE.name, async () => {
    await sendOperatorDigest({ ...deps, recipients, now: new Date() });
  });
}
