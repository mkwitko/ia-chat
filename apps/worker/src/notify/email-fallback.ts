import type { EmailSender } from '@app/core';
import type { Db } from '@app/db';
import { ownerEmail } from '../trial/owner-email.ts';
import { NotifyReason, type Notice } from './reasons.ts';

// H-249: a notice that reached no device was logged as "professional notified". The ones a patient
// is waiting on go to the owner's e-mail instead. Same text as the push: no name, no content.

export const CHANNEL_DOWN = 'channel_down';
export const CALENDAR_DOWN = 'calendar_down';
const ESSENTIAL = new Set<string>([
  NotifyReason.urgency,
  NotifyReason.handoff,
  NotifyReason.clientWaiting,
  NotifyReason.clientFile,
  NotifyReason.clientPaid,
  NotifyReason.handoffReminder,
  NotifyReason.turnTimeout,
  NotifyReason.draftPending,
  CHANNEL_DOWN,
  CALENDAR_DOWN,
]);
const HINT =
  'Você recebeu este e-mail porque nenhum aparelho seu recebe os avisos do assistente. Ative as notificações no painel, em Mais.';

export type Fallback = (tenantId: string, notice: Notice, reason: string) => Promise<void>;

export function emailFallback(deps: { db: Db; email: EmailSender; panelUrl: string }): Fallback {
  return async (tenantId, notice, reason) => {
    if (!ESSENTIAL.has(reason)) return;
    const to = await ownerEmail(deps.db, tenantId);
    if (!to) return;
    const text = `${notice.body}\n\n${deps.panelUrl}${notice.url}\n\n${HINT}`;
    await deps.email.send({ to, subject: notice.title, text });
  };
}
