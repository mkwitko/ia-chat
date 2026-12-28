import { randomUUID } from 'node:crypto';
import { Feature, PreregField } from '@app/core';
import { FeatureKey, Plan } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { conversation, db } from './agent-fixtures.ts';
import { loadAgentInput } from './context.ts';
import { conversationTools, ToolName, type ToolContext } from './tools.ts';

// Research 09 #15 (H-110): optional administrative pre-registration; only what the owner allowed,
// only valid values, only for newcomers, once.

afterAll(() => db.client.$disconnect());

type Execute = (input: object, options: object) => Promise<unknown>;
const ALL = Object.values(PreregField);
const NOW = new Date('2027-01-04T12:00:00Z');

async function world(options: { on?: boolean; fields?: PreregField[] } = {}) {
  const { on = true, fields = ALL } = options;
  const scope = await conversation({ plan: Plan.agenda });
  await db.withTenant(scope.tenantId, async (tx) => {
    await tx.tenant.update({
      where: { id: scope.tenantId },
      data: { preregistrationFields: fields },
    });
    await tx.featureSetting.create({
      data: { tenantId: scope.tenantId, feature: FeatureKey.patient_preregistration, enabled: on },
    });
  });
  return scope;
}

const loaded = (scope: { tenantId: string; conversationId: string }) =>
  db.withTenant(scope.tenantId, (tx) => loadAgentInput(tx, scope.conversationId, NOW));

function toolsFor(
  scope: { tenantId: string; contactId: string; conversationId: string },
  fields: PreregField[],
) {
  const context: ToolContext = {
    db,
    tenantId: scope.tenantId,
    contactId: scope.contactId,
    conversationId: scope.conversationId,
    turnId: randomUUID(),
    turnVersion: 0,
    now: NOW,
    timezone: 'America/Sao_Paulo',
    effects: { handoff: false },
    health: () => Promise.resolve(false),
    features: new Set([Feature.patientPreregistration]),
    preregistration: fields,
  };
  return conversationTools(context, { plan: Plan.agenda });
}

async function register(tools: ReturnType<typeof toolsFor>, input: object) {
  const execute = tools[ToolName.preregistration]?.execute as Execute | undefined;
  if (!execute) throw new Error('no pre-registration tool');
  await execute(input, { toolCallId: 'call', messages: [], context: {} });
}

const contactOf = (scope: { tenantId: string; contactId: string }) =>
  db.withTenant(scope.tenantId, (tx) =>
    tx.contact.findUniqueOrThrow({ where: { id: scope.contactId } }),
  );

describe('pre-registration tool', () => {
  it('saves the three fields the patient gave', async () => {
    const scope = await world();
    await register(toolsFor(scope, ALL), {
      nome_completo: 'Ana Souza',
      data_nascimento: '1988-03-09',
      como_conheceu: 'instagram',
    });
    const contact = await contactOf(scope);
    expect(contact.name).toBe('Ana Souza');
    expect(contact.birthDate?.toISOString().slice(0, 10)).toBe('1988-03-09');
    expect(contact.heardFrom).toBe('instagram');
  });

  it('drops invalid values and fields the owner did not allow', async () => {
    const scope = await world({ fields: [PreregField.heardFrom] });
    await register(toolsFor(scope, [PreregField.heardFrom]), {
      nome_completo: 'Ana Souza',
      data_nascimento: '2999-01-01',
      como_conheceu: 'google',
    });
    const contact = await contactOf(scope);
    expect(contact.name).toBeNull();
    expect(contact.birthDate).toBeNull();
    expect(contact.heardFrom).toBe('google');
  });

  it('refuses a name that is a sentence (health text never becomes a name)', async () => {
    const scope = await world();
    await register(toolsFor(scope, ALL), { nome_completo: 'estou com dor nas costas faz 3 meses' });
    expect((await contactOf(scope)).name).toBeNull();
  });
});

describe('what the prompt may ask', () => {
  it('asks a newcomer for the configured fields, in words', async () => {
    const scope = await world({ fields: [PreregField.birthDate, PreregField.heardFrom] });
    const input = await loaded(scope);
    expect(input.state.preregistration).toEqual([
      'a data de nascimento',
      'como conheceu o consultório',
    ]);
    expect(input.preregistration).toEqual([PreregField.birthDate, PreregField.heardFrom]);
  });

  it('asks nothing with the feature off', async () => {
    const input = await loaded(await world({ on: false }));
    expect(input.state.preregistration).toBeUndefined();
    expect(input.preregistration).toEqual([]);
  });

  it('asks nothing of a contact with an appointment on file', async () => {
    const scope = await world();
    await db.withTenant(scope.tenantId, async (tx) => {
      const professional = await tx.professional.findFirstOrThrow();
      const service = await tx.service.findFirstOrThrow();
      await tx.appointment.create({
        data: {
          tenantId: scope.tenantId,
          contactId: scope.contactId,
          professionalId: professional.id,
          serviceId: service.id,
          startsAt: new Date('2027-01-10T12:00:00Z'),
          endsAt: new Date('2027-01-10T13:00:00Z'),
        },
      });
    });
    expect((await loaded(scope)).state.preregistration).toBeUndefined();
  });

  it('treats a client the professional marked as known, on every turn (H-283)', async () => {
    const scope = await world();
    expect((await loaded(scope)).state.preferences?.markedClient).toBeUndefined();
    await db.withTenant(scope.tenantId, (tx) =>
      tx.contact.update({ where: { id: scope.contactId }, data: { returningClient: true } }),
    );
    const { state } = await loaded(scope);
    expect(state.preregistration).toBeUndefined();
    expect(state.preferences?.markedClient).toBe(true);
  });

  it('skips what the record already has', async () => {
    const scope = await world();
    await db.withTenant(scope.tenantId, (tx) =>
      tx.contact.update({
        where: { id: scope.contactId },
        data: { name: 'Ana Souza', birthDate: new Date('1988-03-09'), heardFrom: 'google' },
      }),
    );
    expect((await loaded(scope)).state.preregistration).toBeUndefined();
  });
});
