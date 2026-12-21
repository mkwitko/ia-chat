import { ContentType, type MessageContent } from '@app/channels';
import {
  ActorType,
  ControlReason,
  ConversationControl,
  MessageDirection,
  setControl,
  type Tx,
} from '@app/db';

/** H-218: an echo this close to the patient's message, with a greeting seen elsewhere, is automatic. */
const AUTOMATIC_WINDOW_MS = 15_000;
const LOOKBACK_DAYS = 30;
const DAY_MS = 86_400_000;
const LOOKBACK_MS = LOOKBACK_DAYS * DAY_MS;
const MAX_CANDIDATES = 500;

const normalise = (text: string) => text.replace(/\s+/g, ' ').trim();

interface EchoCheck {
  tenantId: string;
  conversationId: string;
  content: MessageContent;
  at: Date;
}

/**
 * H-218: Meta's echo payload has no "automated" flag, so the WhatsApp Business app's greeting and
 * away messages are told apart by a heuristic: sent within 15 s of the patient's last message AND
 * the exact text (whitespace normalised) was already echoed in another conversation of the tenant
 * in the last 30 days. A first-time greeting still takes control (conservative).
 * ponytail: compares up to 500 recent echo texts in memory; add a stored text hash if that grows.
 */
async function isAutomaticEcho(tx: Tx, echo: EchoCheck): Promise<boolean> {
  if (echo.content.type !== ContentType.text) return false;
  const lastPatient = await tx.message.findFirst({
    where: { conversationId: echo.conversationId, direction: MessageDirection.inbound },
    orderBy: { providerTimestamp: 'desc' },
    select: { providerTimestamp: true },
  });
  if (!lastPatient?.providerTimestamp) return false;
  const gap = Math.abs(echo.at.getTime() - lastPatient.providerTimestamp.getTime());
  if (gap > AUTOMATIC_WINDOW_MS) return false;
  const text = normalise(echo.content.text);
  const others = await tx.message.findMany({
    where: {
      tenantId: echo.tenantId,
      conversationId: { not: echo.conversationId },
      sentFromPhone: true,
      text: { not: null },
      createdAt: { gte: new Date(Date.now() - LOOKBACK_MS) },
    },
    select: { text: true },
    orderBy: { createdAt: 'desc' },
    take: MAX_CANDIDATES,
  });
  return others.some((other) => normalise(other.text ?? '') === text);
}

/** RF-30: the owner answered from the phone, unless it was the app's automatic message (H-218). */
export async function takeOverOnEcho(tx: Tx, echo: EchoCheck): Promise<void> {
  if (await isAutomaticEcho(tx, echo)) return;
  await setControl(tx, {
    tenantId: echo.tenantId,
    conversationId: echo.conversationId,
    to: ConversationControl.human,
    reason: ControlReason.ownerEcho,
    actor: { type: ActorType.user },
  });
}
