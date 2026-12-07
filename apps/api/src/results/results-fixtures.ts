import { randomUUID } from 'node:crypto';
import type { Tx } from '@app/db';

// Fictitious data with hand-computed counts for the Resultados reconciliation (M-07). The
// timezone is America/Sao_Paulo (UTC-3), so the November range is [Nov 1 03:00Z, Dec 1 03:00Z).

const YEAR = 2026;
const DEFAULT_HOUR = 10;
const SECOND = 1000;
const HANDOFF = 'agent_handoff';
const PANEL = 'dashboard';
const SAFETY = 'safety';

/** An instant of 2026 in UTC: `utc(11, 3)` is Nov 3 at 10:00Z. */
export const utc = (month: number, day: number, ...time: [hour?: number, minute?: number]) =>
  new Date(Date.UTC(YEAR, month - 1, day, time[0] ?? DEFAULT_HOUR, time[1] ?? 0));

export const NOW = utc(11, 15, 15);

interface Lead {
  createdAt: Date;
  origin?: 'referral' | 'manual' | 'imported';
  /** H-110: the new contact's own answer to "como conheceu". */
  heardFrom?: 'instagram' | 'google';
  inbound?: { at: Date; imported?: boolean }[];
  reply?: { author: 'ai' | 'human'; afterSeconds: number; imported?: boolean };
  handoff?: { at: Date; reason: string };
  /** The assistant's reply went out as a draft the professional approved. */
  approvedDraft?: boolean;
  /** Urgency left only in the conversation's state (no audit row): still counts as with you. */
  urgentNow?: Date;
}

const wrote = (...dates: Date[]) => dates.map((at) => ({ at }));
const OCT_31_LOCAL_2359 = utc(11, 1, 2, 59);
const NOV_1_LOCAL_0000 = utc(11, 1, 3, 0);
const NOV_30_LOCAL_2359 = utc(12, 1, 2, 59);
const DEC_1_LOCAL_0000 = utc(12, 1, 3, 0);

/** Leads of the fixture; the comment on each says what the metrics must do with it. */
export const LEADS: Lead[] = [
  // answered by the assistant in 60 s, through a draft the professional approved: with you
  {
    createdAt: utc(11, 2),
    inbound: wrote(utc(11, 2)),
    reply: { author: 'ai', afterSeconds: 60 },
    approvedDraft: true,
  },
  // answered by a human in 180 s, then the assistant handed off
  {
    createdAt: utc(11, 3),
    inbound: wrote(utc(11, 3)),
    reply: { author: 'human', afterSeconds: 180 },
    handoff: { at: utc(11, 3, 11), reason: HANDOFF },
  },
  // answered in 600 s; the owner took over from the panel: with you
  {
    createdAt: utc(11, 4),
    heardFrom: 'google',
    inbound: wrote(utc(11, 4)),
    reply: { author: 'ai', afterSeconds: 600 },
    handoff: { at: utc(11, 4, 11), reason: PANEL },
  },
  // unanswered referral, possible urgency (safety) still waiting: with you
  {
    createdAt: utc(11, 5),
    origin: 'referral',
    heardFrom: 'instagram',
    inbound: wrote(utc(11, 5)),
    urgentNow: utc(11, 5, 11),
  },
  // created by hand, never wrote: a lead by origin, not a new conversation
  { createdAt: utc(11, 6), origin: 'manual' },
  // old contact, imported history in November: counts nowhere (E-24b)
  {
    createdAt: utc(10, 20),
    origin: 'imported',
    inbound: [{ at: utc(11, 7), imported: true }],
    reply: { author: 'human', afterSeconds: 30, imported: true },
  },
  // 23:59 of Oct 31 local: October
  { createdAt: OCT_31_LOCAL_2359, inbound: wrote(OCT_31_LOCAL_2359) },
  // 00:00 of Nov 1 local: November
  { createdAt: NOV_1_LOCAL_0000, inbound: wrote(NOV_1_LOCAL_0000) },
  // 23:59 of Nov 30 local: November
  { createdAt: NOV_30_LOCAL_2359, inbound: wrote(NOV_30_LOCAL_2359) },
  // 00:00 of Dec 1 local: December
  { createdAt: DEC_1_LOCAL_0000, inbound: wrote(DEC_1_LOCAL_0000) },
  // October contact, first message in October, writes again in November: active, not new
  {
    createdAt: utc(10, 10),
    inbound: wrote(utc(10, 10), utc(11, 8)),
    reply: { author: 'ai', afterSeconds: 120 },
    handoff: { at: utc(10, 10, 11), reason: HANDOFF },
  },
];

interface Seeded {
  tenantId: string;
  conversationId: string;
  channelId: string;
}

async function seedMessages(tx: Tx, seeded: Seeded, lead: Lead): Promise<void> {
  const base = { ...seeded, type: 'text' as const };
  for (const { at, imported } of lead.inbound ?? []) {
    const data = {
      direction: 'inbound' as const,
      author: 'patient' as const,
      status: 'received' as const,
    };
    await tx.message.create({
      data: { ...base, ...data, createdAt: at, imported: imported ?? false },
    });
  }
  const first = lead.inbound?.[0]?.at;
  if (!lead.reply || !first) return;
  const { author, afterSeconds, imported } = lead.reply;
  await tx.message.create({
    data: {
      ...base,
      direction: 'outbound',
      author,
      status: 'sent',
      createdAt: new Date(first.getTime() + afterSeconds * SECOND),
      imported: imported ?? false,
    },
  });
}

const leadColumns = ({ origin, heardFrom }: Lead) => ({
  ...(origin ? { origin } : {}),
  ...(heardFrom ? { heardFrom } : {}),
});

/** Seeds one tenant with the leads; returns the contact ids in the order of `LEADS`. */
export async function seedLeads(tx: Tx, tenantId: string): Promise<string[]> {
  const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
  const contactIds: string[] = [];
  for (const lead of LEADS) {
    const contact = await tx.contact.create({
      data: {
        tenantId,
        bsuid: `BR.${randomUUID()}`,
        name: 'Paciente Fictício',
        createdAt: lead.createdAt,
        ...leadColumns(lead),
      },
    });
    contactIds.push(contact.id);
    const urgent = lead.urgentNow
      ? { control: 'human' as const, controlReason: SAFETY, controlChangedAt: lead.urgentNow }
      : {};
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id, ...urgent },
    });
    await seedMessages(
      tx,
      { tenantId, conversationId: conversation.id, channelId: channel.id },
      lead,
    );
    if (lead.approvedDraft) {
      const at = lead.inbound?.[0]?.at ?? lead.createdAt;
      await tx.turn.create({
        data: {
          tenantId,
          conversationId: conversation.id,
          version: 0,
          state: 'sent',
          draftText: 'Rascunho fictício',
          startedAt: at,
        },
      });
    }
    if (!lead.handoff) continue;
    await tx.auditLog.create({
      data: {
        tenantId,
        actorType: 'assistant',
        action: 'conversation.control_changed',
        entity: 'conversation',
        entityId: conversation.id,
        after: { control: 'human', reason: lead.handoff.reason },
        createdAt: lead.handoff.at,
      },
    });
  }
  return contactIds;
}
