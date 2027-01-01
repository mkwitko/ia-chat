import { AgentCopy } from '@app/agent';
import { HandoffReason, listUpcoming, readOnly, type Db } from '@app/db';
import type { RespondInput, TurnReply } from '../conversation/turn-types.ts';
import type { AgentInput } from './context.ts';
import { passedOn } from './fixed-reply.ts';
import { refusesMove } from './handoff-guard.ts';
import { joined, recentSaid, repliesBefore, turnMessages } from './turn-text.ts';

// H-310: too late to cancel, and the person does not want another time. Live, the assistant only
// repeated the deadline, 3 of 3, and the professional never knew. The code passes it on and says so.

export async function withLateCancel(
  { db, now }: { db: Db; now: Date },
  reply: TurnReply,
  { turn, input }: { turn: RespondInput; input: AgentInput },
): Promise<TurnReply> {
  if (reply.handoff || reply.silent) return reply;
  const { tenantId } = turn;
  const recent = await recentSaid({ ...turn, db });
  const said = turnMessages(recent);
  if (!refusesMove(joined(said), repliesBefore(recent, said.length))) return reply;
  const upcoming = await listUpcoming(readOnly(db), { tenantId, contactId: input.contactId, now });
  const text = AgentCopy.lateCancel(input.profile);
  const late = upcoming.length > 0 && upcoming.every((one) => now > one.cancelUntil);
  return late ? { ...reply, ...passedOn(text, HandoffReason.agenda) } : reply;
}
