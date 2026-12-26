import type { MessageContent } from '@app/channels';
import { CONSENT_ANSWER_HOURS, CONSENT_QUESTION, readConsentAnswer } from '@app/core';
import {
  ConsentActor,
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  MessageAuthor,
  recordConsent,
  type Tx,
} from '@app/db';
import { contentColumns } from './message-row.ts';

// H-269: the client's answer to "Posso te avisar...", read by code (button title, digit or a plain
// yes/no). Anything else, or a yes to something said after the question, gets the normal turn.

const MS_PER_HOUR = 3_600_000;

export interface ConsentAnswer {
  tenantId: string;
  contactId: string;
  conversationId: string;
  content: MessageContent;
  now: Date;
}

/** True when the message answered the open question: the caller skips the model turn. */
export async function recordConsentAnswer(tx: Tx, input: ConsentAnswer): Promise<boolean> {
  const { tenantId, contactId, conversationId, now } = input;
  const { text } = contentColumns(input.content);
  const agreed = text === null ? null : readConsentAnswer(text);
  if (agreed === null) return false;
  // The last thing we said must be the question: "sim" to a reminder is not an agreement.
  const last = await tx.message.findFirst({
    where: { conversationId, author: { not: MessageAuthor.patient } },
    orderBy: { createdAt: 'desc' },
    select: { text: true, author: true, createdAt: true },
  });
  if (last?.author !== MessageAuthor.system || !last.text?.includes(CONSENT_QUESTION)) return false;
  if (now.getTime() - last.createdAt.getTime() > CONSENT_ANSWER_HOURS * MS_PER_HOUR) return false;
  const answered = await tx.consentEvent.count({
    where: { contactId, category: ConsentCategory.marketing, createdAt: { gte: last.createdAt } },
  });
  // A second tap of the same question is swallowed; the first answer stands.
  if (answered > 0) return true;
  return recordConsent(tx, {
    tenantId,
    contactId,
    kind: agreed ? ConsentKind.opt_in : ConsentKind.opt_out,
    category: ConsentCategory.marketing,
    source: ConsentSource.patient_message,
    actor: { type: ConsentActor.contact },
    noticeText: last.text,
    now,
  });
}
