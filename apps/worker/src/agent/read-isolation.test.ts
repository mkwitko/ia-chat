import { AgendaToolName, loadCommitted, ToolName } from '@app/agent';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadAgentInput } from './context.ts';
import {
  createToolDb,
  MONDAY_9,
  NEXT_TURN,
  OFFER_TIME,
  PATIENT_NAME,
  runTool,
  toolTenant,
  type ToolBase,
} from './tool-fixture.ts';

// JOR-01 (3D): what the agent reads for one tenant never shows another's rows, even when the
// ids of the other tenant's contact and conversation reach its context.

const db = createToolDb();
afterAll(() => db.client.$disconnect());

let owner: ToolBase;
let intruder: ToolBase;

beforeAll(async () => {
  owner = await toolTenant(db);
  intruder = await toolTenant(db);
  const call = (name: string, input: object, now = NEXT_TURN) =>
    runTool(owner, { name, input }, { now });
  await call(
    AgendaToolName.availability,
    { servico: 'sessao', a_partir_de: '2027-01-01' },
    OFFER_TIME,
  );
  await call(AgendaToolName.book, {
    servico: 'Sessão',
    inicio: MONDAY_9,
    nome_paciente: PATIENT_NAME,
    confirmado: true,
  });
});

/** The intruder's tenant with the owner's contact and conversation ids. */
const crossed = (): ToolBase => ({
  ...intruder,
  contactId: owner.contactId,
  conversationId: owner.conversationId,
});

describe('agent reads across tenants', () => {
  it('the owner sees its appointment', async () => {
    const out = await runTool(owner, { name: AgendaToolName.list, input: {} });
    expect(out.agendamentos).toHaveLength(1);
  });

  it('the visit that started minutes ago is still there, and gone when it ends (H-261)', async () => {
    const start = new Date(MONDAY_9).getTime();
    const at = async (minutes: number) => {
      const now = new Date(start + minutes * 60_000);
      const list = await runTool(owner, { name: AgendaToolName.list, input: {} }, { now });
      const state = await db.withTenant(owner.tenantId, (tx) =>
        loadCommitted(tx, {
          contactId: owner.contactId,
          conversationId: owner.conversationId,
          since: null,
          now,
          timezone: owner.timezone,
        }),
      );
      return { list: list.agendamentos, state: state.appointments };
    };
    const late = await at(10);
    expect(late.list).toMatchObject([{ ja_comecou: true }]);
    expect(late.state.join()).toContain('JÁ COMEÇOU');
    expect((await at(24 * 60)).state).toEqual([]);
  });

  it('read tools with the other tenant ids see nothing', async () => {
    const list = await runTool(crossed(), { name: AgendaToolName.list, input: {} });
    expect(list.agendamentos).toEqual([]);
    const packages = await runTool(crossed(), { name: ToolName.packages, input: {} });
    expect(packages.pacotes).toEqual([]);
  });

  it('the turn context and the committed state of another tenant are not readable', async () => {
    await expect(
      db.withTenant(intruder.tenantId, (tx) => loadAgentInput(tx, owner.conversationId, NEXT_TURN)),
    ).rejects.toThrow();
    // Refused (the conversation is not there) or empty: never the owner's appointment.
    const committed = await db
      .withTenant(intruder.tenantId, (tx) =>
        loadCommitted(tx, {
          contactId: owner.contactId,
          conversationId: owner.conversationId,
          since: null,
          now: NEXT_TURN,
          timezone: owner.timezone,
        }),
      )
      .catch(() => null);
    expect(committed?.appointments ?? []).toEqual([]);
    expect(committed?.done ?? []).toEqual([]);
  });
});
