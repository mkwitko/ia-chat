import { AgentCopy, VisitNotice } from '@app/agent';
import { AppointmentStatus, MessageType, type Db, type Tx } from '@app/db';
import { readMediaInfo } from '@app/core';
import { sentToday } from '../conversation/recent-fixed.ts';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import { fixed } from './fixed-reply.ts';

/** H-305: files sent within this time are one batch. H-308: a talk this recent is still going on. */
const FILE_BATCH_MS = 3_600_000;
/** H-308: a visit this close, before or after, makes the file part of the care. */
const NEAR_VISIT_MS = 604_800_000; // 7 days
const PICTURE = /^(?:image|video)\//;

/**
 * Image or document alone: nothing is read (RN-22). H-305: the professional is told and the
 * assistant goes on. More files of the same batch get no second answer nor a second notice.
 * H-308: a picture or video out of the blue (a greeting card, a forwarded clip) gets no answer.
 */
export async function fileReply(
  db: Db,
  turn: RespondInput,
  { contactId, now }: { contactId: string; now: Date },
): Promise<TurnReply | null> {
  const { tenantId, conversationId } = turn;
  const text = AgentCopy.mediaReceived;
  const said = await sentToday(db, { tenantId, conversationId, text, windowMs: FILE_BATCH_MS });
  if (said) return null;
  const answer = await db.withTenant(
    tenantId,
    async (tx) =>
      !(await onlyPictures(tx, turn)) ||
      (await talking(tx, turn, now)) ||
      (await nearVisit(tx, contactId, now)),
  );
  return answer ? { ...fixed(text, false), visitNotice: VisitNotice.file } : null;
}

/** WhatsApp also sends a video as a document. A PDF is never a greeting. */
async function onlyPictures(tx: Tx, { messages }: RespondInput): Promise<boolean> {
  const rows = await tx.message.findMany({
    where: { id: { in: messages.map(({ id }) => id) }, type: MessageType.document },
    select: { media: true },
  });
  const documents = messages.filter(({ type }) => type === MessageType.document);
  return (
    rows.length === documents.length &&
    rows.every(({ media }) => PICTURE.test(readMediaInfo(media)?.mime ?? ''))
  );
}

/** Words from either side in the last hour, other than this turn's. */
async function talking(tx: Tx, { conversationId, messages }: RespondInput, now: Date) {
  const words = await tx.message.count({
    where: {
      conversationId,
      id: { notIn: messages.map(({ id }) => id) },
      text: { not: null },
      createdAt: { gte: new Date(now.getTime() - FILE_BATCH_MS) },
    },
  });
  return words > 0;
}

async function nearVisit(tx: Tx, contactId: string, now: Date): Promise<boolean> {
  const at = (ms: number) => new Date(now.getTime() + ms);
  const visits = await tx.appointment.count({
    where: {
      contactId,
      status: { not: AppointmentStatus.cancelled },
      startsAt: { gte: at(-NEAR_VISIT_MS), lte: at(NEAR_VISIT_MS) },
    },
  });
  return visits > 0;
}
