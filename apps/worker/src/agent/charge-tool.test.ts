import { randomUUID } from 'node:crypto';
import { crc16, type Feature } from '@app/core';
import { createDb, Plan } from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { conversationTools, ToolName, type ToolContext, type ToolEffects } from './tools.ts';

// H-107 with the database and no model: the code is the system's, the charge waits for "Recebi",
// and the model is never handed the code. Fictitious data.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const SESSION_CENTS = 18_000;
const PACKAGE_CENTS = 80_000;

let base: Omit<ToolContext, 'effects'>;
let tenantId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: {
      name: 'Cobrança (fictício)',
      slug: `chg-${randomUUID()}`,
      plan: Plan.pro,
      businessProfile: {
        packages: [{ name: 'Pacote 4 sessões', priceCents: PACKAGE_CENTS, sessions: 4 }],
      },
    },
  });
  tenantId = tenant.id;
  base = await db.withTenant(tenantId, async (tx) => {
    await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: SESSION_CENTS },
    });
    await tx.depositSettings.create({
      data: {
        tenantId,
        pixKey: 'pix@exemplo.com',
        receiverName: 'Clinica Exemplo',
        city: 'Sao Paulo',
      },
    });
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

async function ask(input: object, features?: ReadonlySet<Feature>) {
  const effects: ToolEffects = { handoff: false };
  const tools = conversationTools({ ...base, effects, features }, { plan: Plan.pro });
  const execute = tools[ToolName.pixCharge]?.execute as Execute | undefined;
  if (!execute) throw new Error('no charge tool');
  const output = await execute(input, { toolCallId: 'call', messages: [], context: {} });
  return { output, effects };
}

describe('enviar_pix_de_pagamento (H-107)', () => {
  it('leaves a valid Pix code in the effects, not in the output, and a pending charge', async () => {
    const { output, effects } = await ask({ tipo: 'sessao' });
    expect(output).toMatchObject({
      situacao_cobranca: 'aguardando',
      valor_centavos: SESSION_CENTS,
    });
    const code = effects.pixCode ?? '';
    expect(code).toContain('5406180.00');
    expect(crc16(code.slice(0, -4))).toBe(code.slice(-4));
    expect(JSON.stringify(output)).not.toContain(code);
    const rows = await db.withTenant(tenantId, (tx) => tx.sessionCharge.findMany());
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe('pending');
  });

  it('asking again reuses the waiting charge; a package comes from the profile', async () => {
    await ask({ tipo: 'sessao' });
    await ask({ tipo: 'sessao' });
    const pack = await ask({ tipo: 'pacote', nome: 'pacote' });
    expect(pack.output).toMatchObject({ valor_centavos: PACKAGE_CENTS });
    expect(await db.withTenant(tenantId, (tx) => tx.sessionCharge.count())).toBe(2);
  });

  it('refuses without a Pix key, and the tool is absent when the feature is off', async () => {
    await db.withTenant(tenantId, (tx) => tx.depositSettings.delete({ where: { tenantId } }));
    const { output, effects } = await ask({ tipo: 'sessao' });
    expect(output.erro).toBe('sem_chave_pix');
    expect(effects.pixCode).toBeUndefined();
    await expect(ask({ tipo: 'sessao' }, new Set())).rejects.toThrow('no charge tool');
  });
});
