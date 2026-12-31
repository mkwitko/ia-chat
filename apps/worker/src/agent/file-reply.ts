import { AgentCopy, VisitNotice } from '@app/agent';
import type { Db } from '@app/db';
import { sentToday } from '../conversation/recent-fixed.ts';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import { fixed } from './fixed-reply.ts';

/** H-305: files sent within this time are one batch. */
const FILE_BATCH_MS = 3_600_000;

/**
 * Image or document alone: nothing is read (RN-22). H-305: the professional is told and the
 * assistant goes on. More files of the same batch get no second answer nor a second notice.
 */
export async function fileReply(db: Db, turn: RespondInput): Promise<TurnReply | null> {
  const { tenantId, conversationId } = turn;
  const text = AgentCopy.mediaReceived;
  const said = await sentToday(db, { tenantId, conversationId, text, windowMs: FILE_BATCH_MS });
  return said ? null : { ...fixed(text, false), visitNotice: VisitNotice.file };
}
