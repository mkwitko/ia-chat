import type { ChannelSend } from '@app/channels';
import { Feature } from '@app/core';
import { SessionChargeStatus, type Tx } from '@app/db';
import type { TenantContext } from '../auth/tenant-guard.ts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod';
import { Permission } from '../auth/access.ts';
import { requireTenant } from '../auth/tenant-guard.ts';
import { OutboundResult, sendFromPanel } from '../conversations/outbound.ts';
import { sendFailureReason } from '../conversations/send-failure.ts';
import { requireFeature } from '../features/feature-guard.ts';
import { ErrorCode, HttpStatus } from '../http.ts';
import { audit, AuditAction } from '../setup/audit.ts';
import { notFound, tenantOf } from '../setup/guarded.ts';
import { chargeMessages } from './charge-message.ts';
import { CHARGES_PATH } from './charge-routes.ts';

// H-107: "Enviar na conversa": the sentence and then the Pix code, as the professional (sending
// from the panel takes the conversation over, like any message typed there). Nothing is paid by
// sending; only "Recebi" does.
// POST /api/charges/:id/send -> { sent: true } | 404 | 409 no_conversation | 502 send_failed

const params = z.object({ id: z.uuid() });
const ENTITY = 'session_charge';
const SENT = 'sent';

export function registerChargeSend(app: FastifyInstance, send: ChannelSend): void {
  const preHandler = [
    requireTenant(Permission.agendaBook),
    requireFeature(Feature.sessionPixCharge),
  ];
  app.post(`${CHARGES_PATH}/:id/send`, { preHandler }, (request, reply) =>
    sendCharge(request, reply, send),
  );
}

async function sendCharge(request: FastifyRequest, reply: FastifyReply, send: ChannelSend) {
  const parsedParams = params.safeParse(request.params);
  if (!parsedParams.success) return notFound(reply);
  const tenant = tenantOf(request);
  try {
    const result = await tenant.withTenant((tx) =>
      deliverCharge(tx, { tenant, chargeId: parsedParams.data.id, send }),
    );
    if (result === ErrorCode.notFound) return await notFound(reply);
    if (result === ErrorCode.noConversation)
      return await reply.code(HttpStatus.conflict).send({ error: result });
    return { sent: true };
  } catch (error) {
    // Only the reason code is logged: provider messages can echo the recipient.
    const reason = sendFailureReason(error);
    reply.log.error({ reason }, ErrorCode.sendFailed);
    return await reply.code(HttpStatus.badGateway).send({ error: ErrorCode.sendFailed, reason });
  }
}

interface Delivery {
  tenant: TenantContext;
  chargeId: string;
  send: ChannelSend;
}

async function deliverCharge(tx: Tx, { tenant, chargeId, send }: Delivery) {
  const charge = await tx.sessionCharge.findUnique({ where: { id: chargeId } });
  if (charge?.status !== SessionChargeStatus.pending) return ErrorCode.notFound;
  const messages = await chargeMessages(tx, charge);
  const conversation = await tx.conversation.findFirst({
    where: { contactId: charge.contactId },
    orderBy: { lastMessageAt: { sort: 'desc', nulls: 'last' } },
    select: { id: true },
  });
  if (!messages || !conversation) return ErrorCode.noConversation;
  const who = { tenantId: tenant.tenantId, userId: tenant.userId, conversationId: conversation.id };
  for (const text of [messages.text, messages.code]) {
    const outcome = await sendFromPanel(tx, { who, text, send });
    if (outcome !== OutboundResult.sent) return ErrorCode.notFound;
  }
  await audit(tx, tenant, {
    entity: ENTITY,
    entityId: chargeId,
    action: AuditAction.update,
    after: { change: SENT },
  });
  return SENT;
}
