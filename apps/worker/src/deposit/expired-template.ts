import { DepositExpiredTemplate, depositExpiredParams, renderTemplate } from '@app/core';
import { ChannelKind, MessageAuthor, recordOutbound, type Db } from '@app/db';
import { AlertEvent, type Alert } from '@app/observability';
import type { ReminderChannel } from '../reminders/deliver.ts';

// H-60: outside the 24 h window, with the assistant in control (the caller checked that and the
// opt-out), the official channel may send the UTILITY template. The QR code channel has no
// template: the professional is told. The template may still be in review at Meta, so a failure
// is logged (ids and a code only, RN-38) and the caller falls back to the push.

const TEMPLATE_FAILED = 'deposit_expired_template_failed';

export interface ExpiredTemplateInput {
  tenantId: string;
  conversationId: string;
  startsAt: Date;
}

/** True when the template went out. */
export async function sendExpiredTemplate(
  deps: { db: Db; channel: Pick<ReminderChannel, 'sendTemplate'>; alert: Alert },
  input: ExpiredTemplateInput,
): Promise<boolean> {
  const { tenantId, conversationId, startsAt } = input;
  try {
    return await deps.db.withTenant(tenantId, async (tx) => {
      const { channel, tenant } = await tx.conversation.findUniqueOrThrow({
        where: { id: conversationId },
        select: { channel: { select: { kind: true } }, tenant: { select: { timezone: true } } },
      });
      if (channel.kind !== ChannelKind.cloud_api) return false;
      const vars = depositExpiredParams({ startsAt, timezone: tenant.timezone });
      const { providerMessageId } = await deps.channel.sendTemplate(tx, {
        conversationId,
        template: DepositExpiredTemplate,
        vars,
      });
      await recordOutbound(tx, {
        tenantId,
        conversationId,
        author: MessageAuthor.system,
        text: renderTemplate(DepositExpiredTemplate, vars),
        providerMessageId,
      });
      return true;
    });
  } catch (error) {
    deps.alert(
      AlertEvent.deliveryFailure,
      { tenantId, conversationId, code: TEMPLATE_FAILED },
      error,
    );
    return false;
  }
}
