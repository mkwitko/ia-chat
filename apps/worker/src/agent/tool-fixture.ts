import { randomUUID } from 'node:crypto';
import { encryptToken, Feature, PreregField, type NewPatientCharge } from '@app/core';
import { createDb, Plan, type Db } from '@app/db';
import type { PaymentLinkConfig } from './payment-link-tool.ts';
import { conversationTools, type ToolContext } from './tools.ts';

// Test fixture of the tool tests (JOR-01): one fictitious tenant with an agenda, every tool on,
// and a runner that calls a tool the way the model does. Database, no model.

export const PATIENT_NAME = 'Paciente Fictício';
export const OFFER_TIME = new Date('2027-01-01T12:00:00Z');
export const NEXT_TURN = new Date('2027-01-01T12:05:00Z');
export const MONDAY_9 = '2027-01-04T09:00:00-03:00';
export const MONDAY_10 = '2027-01-04T10:00:00-03:00';
const TIMEZONE = 'America/Sao_Paulo';
const WEB_ORIGIN = 'https://painel.exemplo.test';

export const PAYMENTS_KEY = 'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=';
export const FAKE_INVOICE = 'https://sandbox.asaas.com/i/ficticio';

/** An Asaas stand-in that records what was asked of it; nothing leaves the process. */
export function fakeAsaas() {
  const created: NewPatientCharge[] = [];
  const cancelled: string[] = [];
  const client: PaymentLinkConfig['client'] = {
    createCharge: (_key, input) => {
      created.push(input);
      return Promise.resolve({
        id: `pay_${randomUUID()}`,
        status: 'PENDING',
        invoiceUrl: FAKE_INVOICE,
      });
    },
    cancelCharge: (_key, id) => {
      cancelled.push(id);
      return Promise.resolve();
    },
  };
  return { client, created, cancelled };
}

export const FAKE_PAYMENT_LINK: PaymentLinkConfig = {
  client: fakeAsaas().client,
  tokenKey: PAYMENTS_KEY,
  apiKeyEnc: encryptToken('chave-ficticia', PAYMENTS_KEY),
};

const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

/** Every feature the tool set reads, so every tool is offered. */
export const ALL_TOOL_FEATURES: ReadonlySet<Feature> = new Set([
  Feature.waitlist,
  Feature.packageBalance,
  Feature.serviceDiscounts,
  Feature.patientPreregistration,
]);

/** What every tool needs besides the tenant: the plan's Recursos, the links, the pre-registration. */
const TOOL_EXTRAS = {
  features: ALL_TOOL_FEATURES,
  bookingLink: { webOrigin: WEB_ORIGIN, key: undefined },
  paymentLink: FAKE_PAYMENT_LINK,
  preregistration: [PreregField.birthDate],
};

export type ToolBase = Omit<ToolContext, 'now' | 'turnId' | 'effects'>;

export const createToolDb = () => createDb(process.env.DATABASE_URL ?? '', { max: 4 });

/** A fresh tenant: one professional (Monday 9h to 12h), one service, a named contact. */
export async function toolTenant(db: Db): Promise<ToolBase> {
  const tenant = await db.client.tenant.create({
    data: { name: 'Ferramentas (fictício)', slug: `tf-${randomUUID()}`, plan: Plan.pro },
  });
  const tenantId = tenant.id;
  return db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT_NAME },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return {
      db,
      tenantId,
      contactId: contact.id,
      conversationId: conversation.id,
      turnVersion: 0,
      timezone: TIMEZONE,
      health: () => Promise.resolve(false),
      ...TOOL_EXTRAS,
    };
  });
}

type Execute = (input: object, options: object) => Promise<Record<string, unknown>>;

export interface RunOptions {
  now?: Date;
  turnId?: string;
  effects?: ToolContext['effects'];
  proposeOnly?: boolean;
}

/** Calls one tool of the full set, as the model would. */
export function runTool(
  base: ToolBase,
  { name, input }: { name: string; input: object },
  options: RunOptions = {},
) {
  const context: ToolContext = {
    ...base,
    now: options.now ?? NEXT_TURN,
    turnId: options.turnId ?? randomUUID(),
    effects: options.effects ?? { handoff: false },
    proposeOnly: options.proposeOnly,
  };
  const tools = conversationTools(context, { plan: Plan.pro });
  const execute = tools[name]?.execute as Execute | undefined;
  if (!execute) throw new Error(`tool not offered: ${name}`);
  return execute(input, { toolCallId: 'call', messages: [], context: {} });
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const UUID_MARK = '<uuid>';

/** Tool output with ids masked, so a snapshot compares only what the model reads. */
export const masked = (output: unknown): unknown =>
  JSON.parse(JSON.stringify(output).replaceAll(UUID, UUID_MARK)) as unknown;
