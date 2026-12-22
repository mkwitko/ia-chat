import type { PgBoss } from 'pg-boss';
import { CHAT_RESCHEDULE_QUEUE } from './definitions.ts';
import { sendTenantJob } from './tenant-job.ts';

// H-227: each message of the professional (phone echo or panel) arms the check after a quiet
// wait. A newer message arms another job; the older one finds it and skips (debounce).

/** Long enough for the patient's "ok" and the professional's "fechou" to land first. */
export const CHAT_RESCHEDULE_QUIET_MS = 180_000;

export interface ArmChatReschedule {
  tenantId: string;
  conversationId: string;
  /** When the professional's message was stored (`messages.created_at`). */
  at: Date;
}

export type ChatRescheduleArmer = (arm: ArmChatReschedule) => Promise<void>;

export function chatRescheduleArmer(boss: PgBoss): ChatRescheduleArmer {
  return async ({ tenantId, conversationId, at }) => {
    await sendTenantJob({
      boss,
      queue: CHAT_RESCHEDULE_QUEUE.name,
      job: { tenantId, data: { conversationId, at: at.toISOString() } },
      options: {
        startAfter: new Date(Date.now() + CHAT_RESCHEDULE_QUIET_MS),
        singletonKey: `${conversationId}:${at.toISOString()}`,
      },
    });
  };
}
