import { MEDIA_WAIT_MS, MediaState, ReadingKind, readMediaInfo, type MediaInfo } from '@app/core';
import { MessageAuthor, type MessageType, type Tx } from '@app/db';
import type { TurnMessage } from './turn-types.ts';

// E-10 (RF-24): a turn waits for the patient's media (download, transcription) and then
// sees the transcript as text. The media job asks for a new turn when it is done.

interface Row {
  id: string;
  type: MessageType;
  text: string | null;
  media: unknown;
  createdAt: Date;
}

const isWaiting = (row: Row, now: Date): boolean =>
  readMediaInfo(row.media)?.state === MediaState.pending &&
  now.getTime() - row.createdAt.getTime() < MEDIA_WAIT_MS;

/** True while some message still has its media on the way (and the job was not lost). */
export function mediaPending(rows: readonly Row[], now: Date): boolean {
  return rows.some((row) => isWaiting(row, now));
}

/** Nobody watches a video; WhatsApp sends some of them as documents. */
const isVideo = (info: MediaInfo | null): boolean => info?.mime.startsWith('video/') === true;

export function turnMessage(row: Row): TurnMessage {
  const info = readMediaInfo(row.media);
  const { id, type, text } = row;
  return {
    id,
    type,
    text,
    // Still "pending" here means it outlived MEDIA_WAIT_MS: treated as failed.
    mediaUnavailable: info !== null && info.state !== MediaState.stored,
    audioTruncated: info?.truncated === true,
    file: info?.file ?? (isVideo(info) ? { kind: ReadingKind.other } : undefined),
  };
}

/** Everything unanswered since pendingSince, including messages of a discarded turn (A-03). */
export function unansweredMessages(tx: Tx, conversationId: string, pendingSince: Date) {
  return tx.message.findMany({
    where: {
      conversationId,
      imported: false,
      author: MessageAuthor.patient,
      deletedAt: null, // H-271
      createdAt: { gte: pendingSince },
    },
    orderBy: [{ providerTimestamp: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      type: true,
      text: true,
      media: true,
      createdAt: true,
      providerMessageId: true,
    },
  });
}

/** H-271: the person deleted all she had written since the last reply: nothing to answer. */
export async function allDeleted(
  tx: Tx,
  { id, pendingSince }: { id: string; pendingSince: Date | null },
  messages: readonly Row[],
): Promise<boolean> {
  if (messages.length > 0 || !pendingSince) return false;
  const gone = { conversationId: id, deletedAt: { not: null }, createdAt: { gte: pendingSince } };
  if ((await tx.message.count({ where: gone })) === 0) return false;
  await tx.conversation.update({ where: { id }, data: { pendingSince: null } });
  return true;
}
