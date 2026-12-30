import { Task, type AiGateway } from '@app/ai';
import type { Db, Tx } from '@app/db';
import { healthGuard, type EventLog } from './health-guard.ts';
import { HISTORY_LIMIT, SUMMARY_BATCH } from './context.ts';
import { dayLabel } from './said-when.ts';

const INSTRUCTIONS =
  'Resuma em até 5 frases o que já foi tratado nesta conversa de recepção de consultório: pedidos, horários combinados, dúvidas pendentes. Cada linha traz o dia em que foi escrita: escreva os dias combinados com a data (dd/mm), nunca "hoje", "ontem" ou "amanhã". Não inclua informação de saúde. Responda só com o resumo.';
const SUMMARY_TARGET = 'conversations.summary';
const PREVIOUS = 'Resumo anterior:';

export interface SummaryDeps {
  db: Db;
  gateway: AiGateway;
  log: EventLog;
}

interface Scope {
  tenantId: string;
  conversationId: string;
}

/**
 * Spec 04: history beyond the last 20 messages becomes a summary, stored on the
 * conversation and extended only when a batch of messages (H-186) has fallen out of the window.
 */
export async function refreshSummary(deps: SummaryDeps, scope: Scope): Promise<void> {
  const { db, gateway } = deps;
  const older = await db.withTenant(scope.tenantId, (tx) =>
    messagesOutOfWindow(tx, scope.conversationId),
  );
  if (!older) return;
  const transcript = older.messages.map((one) => lineOf(one, older.timezone)).join('\n');
  const { text } = await gateway.generate({
    task: Task.summarize,
    ...scope,
    system: [{ text: INSTRUCTIONS, cache: true }],
    messages: [
      {
        role: 'user',
        content: older.previous
          ? [PREVIOUS, older.previous, '', transcript].join('\n')
          : transcript,
      },
    ],
  });
  // M-03: a summary with health information is not kept; the previous one was already checked,
  // so it stays, and the window still moves on.
  const blocked = await healthGuard({ gateway, log: deps.log, scope })(text, SUMMARY_TARGET);
  const until = older.messages.at(-1)?.createdAt ?? null;
  await db.withTenant(scope.tenantId, (tx) =>
    // H-271: a message deleted while the model wrote drops this summary; the next turn redoes it.
    tx.conversation.updateMany({
      where: {
        id: scope.conversationId,
        summaryUntil: older.previousUntil,
        messages: {
          none: { id: { in: older.messages.map(({ id }) => id) }, deletedAt: { not: null } },
        },
      },
      data: { summary: blocked ? older.previous : text, summaryUntil: until },
    }),
  );
}

async function messagesOutOfWindow(tx: Tx, conversationId: string) {
  const conversation = await tx.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { tenant: { select: { timezone: true } } },
  });
  const window = await tx.message.findMany({
    where: { conversationId, imported: false, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: HISTORY_LIMIT,
    select: { createdAt: true },
  });
  const oldestKept = window.at(-1)?.createdAt;
  if (window.length < HISTORY_LIMIT || !oldestKept) return null;
  const after = conversation.summaryUntil ?? new Date(0);
  const messages = await tx.message.findMany({
    where: {
      conversationId,
      imported: false,
      deletedAt: null,
      createdAt: { gt: after, lt: oldestKept },
    },
    orderBy: { createdAt: 'asc' },
  });
  if (messages.length < SUMMARY_BATCH) return null;
  const { summary: previous, summaryUntil: previousUntil } = conversation;
  return { messages, previous, previousUntil, timezone: conversation.tenant.timezone };
}

/** One message is one line: nobody can write a line with another author's name. */
function lineOf(
  message: { author: string; type: string; text: string | null; createdAt: Date },
  timezone: string,
): string {
  const said = message.text?.replace(/\s+/g, ' ') ?? '[' + message.type + ']';
  return `${message.author} (${dayLabel(message.createdAt, timezone)}): ${said}`;
}
