import {
  PROBLEM_QUESTIONS,
  problemsOf,
  reviewLines,
  scoreOf,
  Speaker,
  type AiGateway,
  type ReviewMessage,
} from '@app/ai';
import { loadTenantContext } from '@app/agent';
import { localDayRange, MessageAuthor, type Db, type TimeRange, type Tx } from '@app/db';

// H-299: every conversation the assistant answered in the previous local day gets a score from 0
// to 10. Jev only says which problems there were; the names are taken out before it reads, and only
// the score and the problems are kept. An internal record: the professional never sees it (H-113).

/** ponytail: a tenant past this many conversations a day has the rest unscored; raise it then. */
const PER_TENANT_DAY = 200;
const YESTERDAY = -1;

const PERSON = 'pessoa';
const OFFICE = 'consultório';

interface Talk {
  id: string;
  contactName: string | null;
  messages: ReviewMessage[];
}

async function talksOf(tx: Tx, range: TimeRange, day: Date): Promise<Talk[]> {
  const inDay = { imported: false, createdAt: { gte: range.start, lt: range.end } };
  const rows = await tx.conversation.findMany({
    where: {
      messages: { some: { ...inDay, author: MessageAuthor.ai } },
      contact: { personal: false },
      scores: { none: { day } },
    },
    take: PER_TENANT_DAY,
    select: {
      id: true,
      contact: { select: { name: true } },
      messages: {
        where: { ...inDay, redactedAt: null, deletedAt: null, text: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: { author: true, text: true },
      },
    },
  });
  return rows.map(({ id, contact, messages }) => ({
    id,
    contactName: contact.name,
    messages: messages.map(({ author, text }) => ({ author, text: text ?? '' })),
  }));
}

async function planOf(tx: Tx, tenantId: string, now: Date) {
  const { timezone } = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { timezone: true },
  });
  const { day: isoDay, start, end } = localDayRange(now, timezone, YESTERDAY);
  const day = new Date(`${isoDay}T00:00:00Z`);
  const { personalNames } = await loadTenantContext(tx, tenantId);
  return { day, names: personalNames, talks: await talksOf(tx, { start, end }, day) };
}

export interface ScoreDeps {
  db: Db;
  gateway: Pick<AiGateway, 'judge'>;
}

/** Scores one tenant's previous local day; a conversation Jev did not answer is left out. */
export async function scoreTenantDay(
  { db, gateway }: ScoreDeps,
  { tenantId, now }: { tenantId: string; now: Date },
): Promise<number> {
  const { day, names, talks } = await db.withTenant(tenantId, (tx) => planOf(tx, tenantId, now));
  let scored = 0;
  for (const { id, contactName, messages } of talks) {
    const lines = reviewLines(messages, [...names, contactName ?? ''].filter(Boolean));
    if (!lines.some(({ speaker }) => speaker === Speaker.patient)) continue;
    const conversa = lines.map(
      ({ speaker, text }) => `${speaker === Speaker.patient ? PERSON : OFFICE}: ${text}`,
    );
    const problems = problemsOf(
      await gateway.judge({ tenantId }, { state: { conversa }, questions: PROBLEM_QUESTIONS }),
    );
    if (!problems) continue;
    const row = { tenantId, conversationId: id, day, score: scoreOf(problems), problems };
    await db.withTenant(tenantId, (tx) => tx.conversationScore.create({ data: row }));
    scored += 1;
  }
  return scored;
}
