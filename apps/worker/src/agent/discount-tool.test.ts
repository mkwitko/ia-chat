import { randomUUID } from 'node:crypto';
import { enabledFeatures, PlanId, type Feature } from '@app/core';
import { createDb, DiscountKind, Plan } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { conversationTools, ToolName, type ToolContext } from './tools.ts';

// H-112 with the database and no model: the tool returns only the owner's active rules over the
// services the assistant quotes, with the amounts calculated. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const PRICE = 20_000;
const PERCENT = 10;
const ON: ReadonlySet<Feature> = enabledFeatures(PlanId.agenda, { service_discounts: true });

let base: Omit<ToolContext, 'effects'>;
let tenantId = '';
let serviceId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Descontos (fictício)', slug: `dt-${randomUUID()}`, plan: Plan.agenda },
  });
  tenantId = tenant.id;
  base = await db.withTenant(tenantId, async (tx) => {
    const service = await tx.service.create({
      data: { tenantId, name: 'Consulta', durationMinutes: 60, priceCents: PRICE },
    });
    serviceId = service.id;
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return {
      db,
      tenantId,
      contactId: contact.id,
      conversationId: conversation.id,
      turnId: randomUUID(),
      now: new Date(),
      timezone: 'America/Sao_Paulo',
      turnVersion: 0,
      health: () => Promise.resolve(false),
    };
  });
});

type Execute = (input: object, options: object) => Promise<Record<string, unknown>>;

function discountTool(features: ReadonlySet<Feature>) {
  const tools = conversationTools(
    { ...base, effects: { handoff: false }, features },
    { plan: Plan.agenda },
  );
  return tools[ToolName.discounts]?.execute as Execute | undefined;
}

const call = (execute: Execute) => execute({}, { toolCallId: 'call', messages: [], context: {} });

describe('consultar_descontos (H-112)', () => {
  it('says the values are fixed when nothing is registered', async () => {
    const execute = discountTool(ON);
    if (!execute) throw new Error('no discount tool');
    expect(String((await call(execute)).aviso)).toContain('fixos');
  });

  it('returns the active rule with the final price and the owner condition', async () => {
    await db.withTenant(tenantId, async (tx) => {
      await tx.serviceDiscount.create({
        data: {
          tenantId,
          serviceId,
          kind: DiscountKind.percent,
          value: PERCENT,
          condition: 'à vista',
        },
      });
      await tx.serviceDiscount.create({
        data: { tenantId, kind: DiscountKind.fixed, value: 5_000, active: false },
      });
    });
    const execute = discountTool(ON);
    if (!execute) throw new Error('no discount tool');
    expect(await call(execute)).toEqual({
      descontos: [
        {
          servico: 'Consulta',
          valor_centavos: PRICE,
          desconto_percentual: PERCENT,
          desconto_centavos: 2_000,
          valor_com_desconto_centavos: 18_000,
          condicao: 'à vista',
        },
      ],
    });
  });

  it('is absent when the feature is off (the default)', () => {
    expect(discountTool(enabledFeatures(PlanId.agenda, {}))).toBeUndefined();
  });
});
