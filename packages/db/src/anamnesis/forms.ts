import {
  ANAMNESIS_LINK_TTL_DAYS,
  MS_PER_DAY,
  activeQuestions,
  makeLinkToken,
  parseQuestions,
} from '@app/core';
import type { Tx } from '../index.ts';

// H-81: one questionnaire link for a client, made by the assistant after a first booking or by
// the professional on the client page. Returns the token once (it is never stored) or null when
// the questionnaire is off or has no question on.

export interface NewForm {
  tenantId: string;
  contactId: string;
  appointmentId?: string;
  now: Date;
}

export async function createAnamnesisForm(tx: Tx, form: NewForm) {
  const settings = await tx.anamnesisSettings.findUnique({ where: { tenantId: form.tenantId } });
  const questions = settings?.enabled ? activeQuestions(parseQuestions(settings.questions)) : [];
  if (questions.length === 0) return null;
  const { token, secretHash } = makeLinkToken(form.tenantId);
  const row = await tx.anamnesisForm.create({
    data: {
      tenantId: form.tenantId,
      contactId: form.contactId,
      appointmentId: form.appointmentId ?? null,
      secretHash,
      questions,
      expiresAt: new Date(form.now.getTime() + ANAMNESIS_LINK_TTL_DAYS * MS_PER_DAY),
    },
    select: { id: true },
  });
  return { id: row.id, token };
}
