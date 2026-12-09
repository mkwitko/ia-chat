import {
  ActorType,
  ConversationControl,
  createDb,
  DiagnosisKind,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
  ToolOutcome,
  TurnState,
  TenantStatus,
  Autonomy,
  type Db,
} from '@app/db';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { notifyOpened, noticeOf } from './notice.ts';
import { sweepDiagnoses } from './sweep.ts';
import { MS_PER_HOUR, SLOW_REPLY_MS, STUCK_HOURS } from './thresholds.ts';

// H-175 with the database: the metrics are read per tenant, a finding is stored and pushed once,
// a second run changes nothing, a recovered tenant is resolved, and tenants never mix.

const db: Db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date();
const HOUR = MS_PER_HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const IN_WINDOW = ago(HOUR);
const IN_BASELINE = ago(48 * HOUR);
const TOOL = 'agendar';

let tenantId = '';
let otherId = '';
const deliver = vi.fn(() => Promise.resolve());
const alert = vi.fn();
const sweep = () => sweepDiagnoses({ db, deliver, alert, onlyTenantId: tenantId }, NOW);
const found = (id = tenantId) =>
  db.withTenant(id, (tx) => tx.diagnosis.findMany({ orderBy: { firstSeenAt: 'asc' } }));
const active = async () => (await found()).filter((row) => row.resolvedAt === null);

beforeEach(async () => {
  deliver.mockClear();
  alert.mockClear();
  tenantId = await makeTenant();
  otherId = await makeTenant();
});

/** A live tenant with one conversation: the minimum the signals read. */
async function makeTenant(): Promise<string> {
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Diagnóstico (fictício)',
      slug: `dx-${randomUUID()}`,
      status: TenantStatus.active,
      autonomy: Autonomy.auto,
    },
  });
  await db.withTenant(tenant.id, async (tx) => {
    const channel = await tx.channel.create({ data: { tenantId: tenant.id, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId: tenant.id, bsuid: `BR.${randomUUID()}` },
    });
    await tx.conversation.create({
      data: { tenantId: tenant.id, channelId: channel.id, contactId: contact.id },
    });
  });
  return tenant.id;
}

async function calls(id: string, spec: { failed: number; ok: number; at: Date; tool?: string }) {
  const tool = spec.tool ?? TOOL;
  const row = (outcome: ToolOutcome) => ({
    tenantId: id,
    tool,
    outcome,
    createdAt: spec.at,
  });
  await db.withTenant(id, async (tx) => {
    await tx.toolCall.createMany({
      data: [
        ...Array.from({ length: spec.failed }, () => row(ToolOutcome.failed)),
        ...Array.from({ length: spec.ok }, () => row(ToolOutcome.ok)),
      ],
    });
  });
}

describe('tool errors', () => {
  it('opens one finding for the failing tool, pushes once and does nothing on a repeat', async () => {
    await calls(tenantId, { failed: 1, ok: 139, at: IN_BASELINE });
    await calls(tenantId, { failed: 8, ok: 12, at: IN_WINDOW });
    expect(await sweep()).toMatchObject({ tenants: 1, findings: 1, failed: 0 });
    const [row, ...rest] = await active();
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ kind: DiagnosisKind.tool_errors, subject: TOOL });
    expect(row?.detail).toEqual({
      failed: 8,
      total: 20,
      baselineFailed: 1,
      baselineTotal: 140,
      windowHours: 24,
    });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(
      tenantId,
      noticeOf(DiagnosisKind.tool_errors),
      expect.anything(),
    );

    await sweep();
    expect(await found()).toHaveLength(1);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('does not alarm a tenant whose failures are its normal', async () => {
    await calls(tenantId, { failed: 210, ok: 490, at: IN_BASELINE });
    await calls(tenantId, { failed: 6, ok: 14, at: IN_WINDOW });
    expect(await sweep()).toMatchObject({ findings: 0 });
    expect(deliver).not.toHaveBeenCalled();
  });

  it('resolves the finding when the tenant recovers, and never pushes a resolved one', async () => {
    await calls(tenantId, { failed: 8, ok: 12, at: IN_WINDOW });
    await sweep();
    await db.withTenant(tenantId, (tx) => tx.toolCall.deleteMany());
    await sweep();
    const [row] = await found();
    expect(row?.resolvedAt).not.toBeNull();
    expect(await active()).toEqual([]);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('keeps the tenants apart: B failing does not make A a finding', async () => {
    await calls(otherId, { failed: 12, ok: 8, at: IN_WINDOW });
    await sweep();
    expect(await found()).toEqual([]);
    expect(await found(otherId)).toEqual([]);
  });

  it('a calendar-down answer on the agenda tools raises calendar_errors', async () => {
    const code = 'agenda_externa_indisponivel';
    await db.withTenant(tenantId, async (tx) => {
      await tx.toolCall.createMany({
        data: [
          ...Array.from({ length: 6 }, () => ({
            tenantId,
            tool: 'consultar_horarios',
            outcome: ToolOutcome.refused,
            errorCode: code,
            createdAt: IN_WINDOW,
          })),
          ...Array.from({ length: 6 }, () => ({
            tenantId,
            tool: 'consultar_horarios',
            outcome: ToolOutcome.ok,
            createdAt: IN_WINDOW,
          })),
        ],
      });
    });
    await sweep();
    expect((await active()).map((row) => row.kind)).toEqual([DiagnosisKind.calendar_errors]);
  });
});

describe('channel, replies and conversations', () => {
  async function outbound(count: number, status: MessageStatus) {
    await db.withTenant(tenantId, async (tx) => {
      const conversation = await tx.conversation.findFirstOrThrow();
      await tx.message.createMany({
        data: Array.from({ length: count }, () => ({
          tenantId,
          conversationId: conversation.id,
          channelId: conversation.channelId,
          direction: MessageDirection.outbound,
          author: MessageAuthor.ai,
          type: MessageType.text,
          status,
          createdAt: IN_WINDOW,
        })),
      });
    });
  }

  it('send failures: failed outbound messages over the 10% floor', async () => {
    await outbound(3, MessageStatus.failed);
    await outbound(12, MessageStatus.sent);
    await sweep();
    expect((await active()).map((row) => row.kind)).toEqual([DiagnosisKind.send_failures]);
  });

  async function turns(count: number, durationMs: number) {
    await db.withTenant(tenantId, async (tx) => {
      const conversation = await tx.conversation.findFirstOrThrow();
      await tx.turn.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          tenantId,
          conversationId: conversation.id,
          version: 100 + index,
          state: TurnState.sent,
          startedAt: new Date(IN_WINDOW.getTime() - durationMs),
          finishedAt: IN_WINDOW,
        })),
      });
    });
  }

  it('slow replies: turns longer than the limit', async () => {
    await turns(12, SLOW_REPLY_MS + 1000);
    await sweep();
    expect((await active()).map((row) => row.kind)).toContain(DiagnosisKind.slow_replies);
  });

  it('fast replies are no finding', async () => {
    await turns(12, SLOW_REPLY_MS / 4);
    await sweep();
    expect(await active()).toEqual([]);
  });

  it('handoff spike: handoffs per reply far above the usual', async () => {
    await turns(20, 1000);
    await db.withTenant(tenantId, async (tx) => {
      const conversation = await tx.conversation.findFirstOrThrow();
      await tx.auditLog.createMany({
        data: Array.from({ length: 10 }, () => ({
          tenantId,
          actorType: ActorType.assistant,
          action: 'conversation.control_changed',
          entity: 'conversation',
          entityId: conversation.id,
          before: { control: ConversationControl.ai, reason: null },
          after: { control: ConversationControl.human, reason: 'agent_handoff' },
          createdAt: IN_WINDOW,
        })),
      });
    });
    await sweep();
    expect((await active()).map((row) => row.kind)).toContain(DiagnosisKind.handoff_spike);
  });

  it('stuck: a patient message unanswered for hours while the assistant is in charge', async () => {
    const stuckSince = ago((STUCK_HOURS + 1) * HOUR);
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.updateMany({ data: { pendingSince: stuckSince } }),
    );
    await sweep();
    const [row] = await active();
    expect(row).toMatchObject({ kind: DiagnosisKind.stuck_conversations });
    expect(row?.detail).toEqual({ count: 1, oldestHours: STUCK_HOURS + 1 });
  });

  it('stuck ignores a conversation the professional holds and a recent wait', async () => {
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.updateMany({ data: { pendingSince: ago(HOUR) } }),
    );
    await sweep();
    expect(await active()).toEqual([]);
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.updateMany({
        data: { pendingSince: ago(10 * HOUR), control: ConversationControl.human },
      }),
    );
    await sweep();
    expect(await active()).toEqual([]);
  });
});

describe('notifyOpened', () => {
  it('shares one push among findings of a kind and marks them all', async () => {
    await db.withTenant(tenantId, async (tx) => {
      for (const subject of ['a', 'b'])
        await tx.diagnosis.create({
          data: {
            tenantId,
            kind: DiagnosisKind.calendar_divergence,
            subject,
            severity: 'warning',
            firstSeenAt: NOW,
            lastSeenAt: NOW,
          },
        });
    });
    await notifyOpened({ db, deliver }, { tenantId, now: NOW });
    await notifyOpened({ db, deliver }, { tenantId, now: NOW });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(deliver).toHaveBeenCalledWith(tenantId, noticeOf(DiagnosisKind.calendar_divergence), {
      reason: DiagnosisKind.calendar_divergence,
      count: 2,
    });
  });

  it('a push that throws is not marked, so the next run tries again', async () => {
    await db.withTenant(tenantId, (tx) =>
      tx.diagnosis.create({
        data: {
          tenantId,
          kind: DiagnosisKind.slow_replies,
          severity: 'warning',
          firstSeenAt: NOW,
          lastSeenAt: NOW,
        },
      }),
    );
    deliver.mockRejectedValueOnce(new Error('push down'));
    await expect(notifyOpened({ db, deliver }, { tenantId, now: NOW })).rejects.toThrow();
    await notifyOpened({ db, deliver }, { tenantId, now: NOW });
    expect(deliver).toHaveBeenCalledTimes(2);
  });
});
