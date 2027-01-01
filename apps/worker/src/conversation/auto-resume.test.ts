import { randomUUID } from 'node:crypto';
import { ContentType, InboundKind, type InboundEvent } from '@app/channels';
import { ConversationControl, createDb } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { applyInboundEvents } from '../inbound/apply.ts';
import { handOff } from './handoff.ts';

// H-211 (owner, 21/12/2026): the assistant answers again once the professional has been quiet
// for the tenant's resume_after_minutes (default 180) in a conversation under human control.

const db = createDb(process.env.DATABASE_URL ?? '');
afterAll(() => db.client.$disconnect());

const DEFAULT_MINUTES = 180;
const MS_PER_MINUTE = 60_000;
const SLACK_MS = 60_000;
const PAST = new Date('2020-01-01T00:00:00Z');

async function setup(resumeAfterMinutes: number | null = DEFAULT_MINUTES) {
  const tenant = await db.client.tenant.create({
    data: { name: 'Retomada (fictício)', slug: `resume-${randomUUID()}`, resumeAfterMinutes },
  });
  const tenantId = tenant.id;
  const channel = await db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api' } }),
  );
  const contact = { bsuid: `BR.${randomUUID()}` };
  const apply = (kind: InboundEvent['kind']) =>
    db.withTenant(tenantId, (tx) =>
      applyInboundEvents(tx, {
        tenantId,
        channelId: channel.id,
        events: [
          {
            kind,
            providerMessageId: `wamid.${randomUUID()}`,
            contact,
            at: new Date(),
            content: { type: ContentType.text, text: 'oi' },
          } as InboundEvent,
        ],
      }),
    );
  const conversation = () => db.withTenant(tenantId, (tx) => tx.conversation.findFirstOrThrow());
  const expire = async () => {
    const { id } = await conversation();
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.update({ where: { id }, data: { pauseExpiresAt: PAST } }),
    );
  };
  return { tenantId, apply, conversation, expire };
}

const minutesAhead = (at: Date | null) =>
  at ? Math.round((at.getTime() - Date.now()) / MS_PER_MINUTE) : null;

describe('auto resume after the professional goes quiet (H-211)', () => {
  it('an owner echo pauses the assistant for the tenant minutes', async () => {
    const t = await setup();
    await t.apply(InboundKind.message);
    await t.apply(InboundKind.ownerEcho);
    const conversation = await t.conversation();
    expect(conversation.control).toBe(ConversationControl.human);
    expect(
      Math.abs((minutesAhead(conversation.pauseExpiresAt) ?? 0) - DEFAULT_MINUTES),
    ).toBeLessThanOrEqual(SLACK_MS / MS_PER_MINUTE);
    const { turns } = await t.apply(InboundKind.message);
    expect(turns).toHaveLength(0);
  });

  it('each new professional message pushes the pause forward', async () => {
    const t = await setup();
    await t.apply(InboundKind.ownerEcho);
    await t.expire();
    await t.apply(InboundKind.ownerEcho);
    expect(minutesAhead((await t.conversation()).pauseExpiresAt)).toBeGreaterThan(0);
  });

  it('after the pause the next patient message goes to the assistant', async () => {
    const t = await setup();
    await t.apply(InboundKind.message);
    await t.apply(InboundKind.ownerEcho);
    await t.expire();
    const { turns } = await t.apply(InboundKind.message);
    expect(turns).toHaveLength(1);
    expect((await t.conversation()).control).toBe(ConversationControl.ai);
  });

  it('who the professional called first stays with the professional, unless a client (H-308)', async () => {
    const t = await setup();
    await t.apply(InboundKind.ownerEcho);
    await t.expire();
    expect((await t.apply(InboundKind.message)).turns).toHaveLength(0);
    expect((await t.conversation()).control).toBe(ConversationControl.human);
    await db.withTenant(t.tenantId, (tx) =>
      tx.contact.updateMany({ data: { returningClient: true } }),
    );
    expect((await t.apply(InboundKind.message)).turns).toHaveLength(1);
  });

  it('a routine handoff also resumes; an urgent one waits for the professional', async () => {
    const routine = await setup();
    await routine.apply(InboundKind.message);
    const { id } = await routine.conversation();
    await db.withTenant(routine.tenantId, (tx) =>
      handOff(tx, { tenantId: routine.tenantId, conversationId: id }),
    );
    expect((await routine.conversation()).pauseExpiresAt).not.toBeNull();

    const urgent = await setup();
    await urgent.apply(InboundKind.message);
    const other = await urgent.conversation();
    await db.withTenant(urgent.tenantId, (tx) =>
      handOff(tx, { tenantId: urgent.tenantId, conversationId: other.id, urgent: true }),
    );
    expect((await urgent.conversation()).pauseExpiresAt).toBeNull();
  });

  it('with the option off only the panel button gives it back', async () => {
    const t = await setup(null);
    await t.apply(InboundKind.ownerEcho);
    expect((await t.conversation()).pauseExpiresAt).toBeNull();
  });
});
