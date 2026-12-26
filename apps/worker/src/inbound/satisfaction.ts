import type { MessageContent } from '@app/channels';
import { readSatisfactionAnswer, SURVEY_ANSWER_HOURS } from '@app/core';
import { MessageAuthor, ScheduledMessageKind, ScheduledMessageState, type Tx } from '@app/db';
import { contentColumns } from './message-row.ts';

// JOR-07 (H-134): the patient's answer to the satisfaction question, read by code (the button
// title, or the digit on the QR code). Only the score is kept; the worker sends the reply. A
// message that is not exactly an option is not an answer: it gets the normal turn (H-117).

const MS_PER_HOUR = 3_600_000;

export interface SurveyAnswer {
  tenantId: string;
  contactId: string;
  content: MessageContent;
  now: Date;
}

/** True when the message answered an open question: the caller skips the model turn. */
export async function recordSurveyAnswer(tx: Tx, input: SurveyAnswer): Promise<boolean> {
  const { text } = contentColumns(input.content);
  const score = text === null ? null : readSatisfactionAnswer(text);
  if (score === null) return false;
  const survey = await tx.scheduledMessage.findFirst({
    where: {
      contactId: input.contactId,
      kind: ScheduledMessageKind.satisfaction_survey,
      state: ScheduledMessageState.sent,
      appointmentId: { not: null },
      sendAt: { gte: new Date(input.now.getTime() - SURVEY_ANSWER_HOURS * MS_PER_HOUR) },
    },
    orderBy: { sendAt: 'desc' },
    select: { appointmentId: true, sendAt: true },
  });
  if (!survey?.appointmentId) return false;
  // H-250: someone spoke after the question, so "2" or "ótimo" answers that (an offered time).
  const spoken = await tx.message.count({
    where: {
      conversation: { contactId: input.contactId },
      author: { in: [MessageAuthor.ai, MessageAuthor.human] },
      createdAt: { gt: survey.sendAt },
    },
  });
  if (spoken > 0) return false;
  // One answer per appointment: a second tap is swallowed and changes nothing.
  await tx.satisfactionResponse.createMany({
    data: {
      tenantId: input.tenantId,
      contactId: input.contactId,
      appointmentId: survey.appointmentId,
      score,
      createdAt: input.now,
    },
    skipDuplicates: true,
  });
  return true;
}
