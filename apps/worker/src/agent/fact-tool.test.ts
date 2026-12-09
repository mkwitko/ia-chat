import { FactKind, FactSource } from '@app/core';
import { ToolName } from '@app/agent';
import {
  AgendaError,
  DayPeriod,
  MessageAuthor,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { factInputSchema, FactToolError } from './fact-tool.ts';
import { createToolDb, NEXT_TURN, runTool, toolTenant, type ToolBase } from './tool-fixture.ts';

// JOR-03 (H-127): registrar_preferencia_do_paciente records only enumerated values the patient
// said about himself, under the turn guard. Database, no model. Fictitious data.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

const DAY_MS = 86_400_000;
const PATIENT_DAYS = 180;
let base: ToolBase;

beforeEach(async () => {
  base = await toolTenant(db);
});

const say = (text: string) =>
  db.withTenant(base.tenantId, async (tx) => {
    const conversation = await tx.conversation.findUniqueOrThrow({
      where: { id: base.conversationId },
    });
    await tx.message.create({
      data: {
        tenantId: base.tenantId,
        channelId: conversation.channelId,
        conversationId: conversation.id,
        type: MessageType.text,
        direction: MessageDirection.inbound,
        author: MessageAuthor.patient,
        text,
        status: MessageStatus.received,
      },
    });
  });

const facts = () =>
  db.withTenant(base.tenantId, (tx) => tx.contactFact.findMany({ orderBy: { kind: 'asc' } }));

const call = (input: object, options: { proposeOnly?: boolean } = {}) =>
  runTool(base, { name: ToolName.preference, input }, options);

describe('registrar_preferencia_do_paciente (H-127)', () => {
  it('records the period, days and service the patient said, for 180 days', async () => {
    await say('Prefiro de manhã, segunda ou quarta. Quero fazer a sessão.');
    const out = await call({ periodo: 'manha', dias: ['segunda', 'quarta'], servico: 'sessao' });
    expect(out).toEqual({ ok: true });
    const rows = await facts();
    expect(rows.map((row) => row.kind)).toEqual([
      FactKind.preferredPeriod,
      FactKind.preferredWeekdays,
      FactKind.serviceInterest,
    ]);
    expect(rows[0]?.period).toBe(DayPeriod.morning);
    expect(rows[1]?.weekdays).toEqual([1, 3]);
    for (const row of rows) {
      expect(row.source).toBe(FactSource.patient);
      expect(row.expiresAt?.getTime()).toBe(NEXT_TURN.getTime() + PATIENT_DAYS * DAY_MS);
    }
  });

  it('the schema accepts only the listed values, never free text', () => {
    const schema = factInputSchema;
    expect(schema.safeParse({ periodo: 'manha' }).success).toBe(true);
    for (const input of [
      { periodo: 'depois do almoço' },
      { dias: ['feriados'] },
      { observacao: 'tem dor nas costas' },
      {},
    ])
      expect(schema.safeParse(input).success).toBe(false);
  });

  it('does not record a period or day the patient did not say', async () => {
    await say('Pode ser qualquer horário.');
    const out = await call({ periodo: 'tarde', dias: ['sexta'] });
    expect(out).toMatchObject({ erro: FactToolError.notSaid });
    expect(await facts()).toEqual([]);
  });

  it('refuses a service that is not registered', async () => {
    const out = await call({ servico: 'massagem tailandesa' });
    expect(out).toMatchObject({ erro: AgendaError.serviceNotFound });
    expect(await facts()).toEqual([]);
  });

  it('keeps what the professional set', async () => {
    await db.withTenant(base.tenantId, (tx) =>
      tx.contactFact.create({
        data: {
          tenantId: base.tenantId,
          contactId: base.contactId,
          kind: FactKind.preferredPeriod,
          source: FactSource.professional,
          period: DayPeriod.evening,
        },
      }),
    );
    await say('Prefiro de manhã.');
    await call({ periodo: 'manha' });
    expect((await facts()).map((row) => row.period)).toEqual([DayPeriod.evening]);
  });

  it('in approve mode it is recorded like the other contact records (H-125), not proposed', async () => {
    await say('Prefiro à noite.');
    const effects = { handoff: false };
    const out = await runTool(
      base,
      { name: ToolName.preference, input: { periodo: 'noite' } },
      { proposeOnly: true, effects },
    );
    expect(out).toEqual({ ok: true });
    expect(effects).not.toHaveProperty('proposal');
    expect((await facts()).map((row) => row.period)).toEqual([DayPeriod.evening]);
  });

  it('on a stale turn records nothing', async () => {
    await say('Prefiro à tarde.');
    await db.withTenant(base.tenantId, (tx) =>
      tx.conversation.update({ where: { id: base.conversationId }, data: { turnVersion: 1 } }),
    );
    const out = await call({ periodo: 'tarde' });
    expect(out).toMatchObject({ erro: AgendaError.turnChanged });
    expect(await facts()).toEqual([]);
  });
});
