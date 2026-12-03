// H-72: golden set candidates from the drafts the owner approved, edited or discarded
// (turns.draft_text against what was sent), and (H-79) the answers rated "Resposta errada". Anonymized in code; the file is local (gitignored),
// never committed. The owner then fills each case's "label".
//   node --env-file=.env packages/agent/scripts/golden-candidates.ts --tenant <uuid> [--limit 50]
import { parseArgs } from 'node:util';
import { parseEnv } from '@app/core';
import { createDb, MessageDirection, TurnState, type Tx } from '@app/db';
import { profileFacts } from '../../ai/eval/golden-facts.ts';
import {
  mergeGolden,
  readGolden,
  toCandidate,
  toRatedCase,
  writeGolden,
  type DraftRow,
  type RatedRow,
} from '../../ai/eval/golden.ts';
import { loadTenantContext } from '../src/profile.ts';

const DEFAULT_LIMIT = 50;
const HISTORY = 10;
const { values } = parseArgs({
  options: {
    tenant: { type: 'string' },
    limit: { type: 'string', default: String(DEFAULT_LIMIT) },
    out: {
      type: 'string',
      default: new URL('../../ai/eval/data/golden.local.json', import.meta.url).pathname,
    },
  },
});
if (!values.tenant) throw new Error('--tenant <uuid> is required');

const db = createDb(parseEnv(process.env).DATABASE_URL);
const rows = await db.withTenant(values.tenant, async (tx) => {
  const context = await loadTenantContext(tx, values.tenant ?? '');
  const shared = { facts: profileFacts(context.profile), names: context.personalNames };
  const input = { limit: Number(values.limit), ...shared };
  return { drafts: await loadDraftRows(tx, input), rated: await loadRatedRows(tx, input) };
});
const existing = readGolden(values.out);
const incoming = [...rows.drafts.map(toCandidate), ...rows.rated.map(toRatedCase)];
const merged = mergeGolden(existing, incoming);
writeGolden(values.out, merged);
console.log(`${String(merged.length - existing.length)} novos candidatos em ${values.out}`);
await db.client.$disconnect();

interface Shared {
  facts: string;
  names: readonly string[];
}

async function loadDraftRows(tx: Tx, input: Shared & { limit: number }): Promise<DraftRow[]> {
  const turns = await tx.turn.findMany({
    where: { draftText: { not: null }, state: { in: [TurnState.sent, TurnState.discarded] } },
    orderBy: { startedAt: 'desc' },
    take: input.limit,
    select: { id: true, conversationId: true, state: true, draftText: true, startedAt: true },
  });
  const rows: DraftRow[] = [];
  for (const turn of turns) rows.push(await draftRow(tx, { turn, shared: input }));
  return rows;
}

interface DraftTurn {
  id: string;
  conversationId: string;
  state: TurnState;
  draftText: string | null;
  startedAt: Date;
}

async function draftRow(tx: Tx, { turn, shared }: { turn: DraftTurn; shared: Shared }) {
  const where = { conversationId: turn.conversationId, imported: false, text: { not: null } };
  const conversation = await tx.conversation.findUniqueOrThrow({
    where: { id: turn.conversationId },
    select: { contact: { select: { name: true } } },
  });
  const before = await tx.message.findMany({
    where: { ...where, createdAt: { lt: turn.startedAt } },
    orderBy: { createdAt: 'desc' },
    take: HISTORY,
    select: { author: true, text: true },
  });
  const sent = await tx.message.findFirst({
    where: { ...where, direction: MessageDirection.outbound, createdAt: { gte: turn.startedAt } },
    orderBy: { createdAt: 'asc' },
    select: { author: true, text: true },
  });
  const discarded = turn.state === TurnState.discarded;
  return {
    turnId: turn.id,
    discarded,
    draft: turn.draftText ?? '',
    sent: !discarded && sent ? { author: sent.author, text: sent.text ?? '' } : null,
    history: before
      .toReversed()
      .map((message) => ({ author: message.author, text: message.text ?? '' })),
    names: [...shared.names, conversation.contact.name ?? ''].filter(Boolean),
    facts: shared.facts,
  } satisfies DraftRow;
}

async function loadRatedRows(tx: Tx, input: Shared & { limit: number }): Promise<RatedRow[]> {
  const ratings = await tx.answerRating.findMany({
    orderBy: { createdAt: 'desc' },
    take: input.limit,
    select: { messageId: true, reason: true },
  });
  const rows: RatedRow[] = [];
  for (const rating of ratings) {
    const message = await tx.message.findFirst({
      where: { id: rating.messageId, text: { not: null } },
      select: {
        conversationId: true,
        text: true,
        createdAt: true,
        conversation: { select: { contact: { select: { name: true } } } },
      },
    });
    if (!message) continue;
    const before = await tx.message.findMany({
      where: {
        conversationId: message.conversationId,
        imported: false,
        text: { not: null },
        createdAt: { lt: message.createdAt },
      },
      orderBy: { createdAt: 'desc' },
      take: HISTORY,
      select: { author: true, text: true },
    });
    rows.push({
      messageId: rating.messageId,
      reason: rating.reason,
      reply: message.text ?? '',
      history: before.toReversed().map((m) => ({ author: m.author, text: m.text ?? '' })),
      names: [...input.names, message.conversation.contact.name ?? ''].filter(Boolean),
      facts: input.facts,
    });
  }
  return rows;
}
