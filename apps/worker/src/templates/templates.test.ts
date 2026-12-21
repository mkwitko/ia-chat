import { randomUUID } from 'node:crypto';
import { ScheduledMessageKind, createDb, submitTemplateText, type TemplateGraph } from '@app/db';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sweepScheduledMessages } from '../reminders/sweep.ts';
import { sweepTemplates, TemplateJob } from './sweep.ts';

// H-214 in the worker: an approved version is what goes out after 24 h, and the jobs reach Meta
// only through a fake graph.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-03T12:00:00Z');
const STARTS_AT = new Date('2027-01-04T12:00:00Z');
const TEXT = 'Tudo certo: {servico} em {data}, até logo.';
const NAME = 'agendamento_confirmado_v2';

let tenantId = '';
const sentVia: string[] = [];
const graph: TemplateGraph & { status: string } = {
  status: 'PENDING',
  createTemplate: (_waba, template) =>
    Promise.resolve({ id: `meta-${template.name}`, status: 'PENDING' }),
  deleteTemplate: () => Promise.resolve(),
  templates: () => Promise.resolve([]),
  templateInfo: () => Promise.resolve({ status: graph.status }),
};

beforeAll(async () => {
  tenantId = (
    await db.client.tenant.create({
      data: { name: 'Modelos (fictício)', slug: `wt-${randomUUID()}` },
    })
  ).id;
  await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 100 },
    });
    const channel = await tx.channel.create({
      data: { tenantId, kind: 'cloud_api', wabaId: `waba-${randomUUID()}`, accessTokenEnc: 'enc' },
    });
    const contact = await tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}` } });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        professionalId: professional.id,
        contactId: contact.id,
        serviceId: service.id,
        startsAt: STARTS_AT,
        endsAt: new Date(STARTS_AT.getTime() + 3_600_000),
      },
    });
    await tx.scheduledMessage.create({
      data: {
        tenantId,
        contactId: contact.id,
        appointmentId: appointment.id,
        conversationId: conversation.id,
        kind: ScheduledMessageKind.confirmation,
        sendAt: NOW,
      },
    });
    await submitTemplateText(tx, {
      tenantId,
      wabaId: 'w',
      kind: 'confirmation',
      text: TEXT,
      source: 'user',
      graph,
      now: NOW,
    });
  });
});

const sweepJob = (job: TemplateJob) =>
  sweepTemplates({
    db,
    alert: vi.fn(),
    now: NOW,
    graphFor: () => graph,
    job,
    onlyTenantId: tenantId,
  });

describe('templates after 24 h', () => {
  it('the status job applies what Meta answers and leaves other tenants alone', async () => {
    expect(await sweepJob(TemplateJob.status)).toBe(1);
    graph.status = 'APPROVED';
    expect(await sweepJob(TemplateJob.status)).toBe(1);
    const row = await db.withTenant(tenantId, (tx) => tx.messageTemplateVersion.findFirstOrThrow());
    expect(row).toMatchObject({ name: NAME, active: true });
  });

  it('sends the approved version outside the window, with its own variables', async () => {
    const channel = {
      send: () => Promise.reject(new Error('no free text outside the window')),
      sendTemplate: (
        _tx: unknown,
        input: { template: { name: string }; vars: readonly string[] },
      ) => {
        sentVia.push(`${input.template.name}:${input.vars.join('|')}`);
        return Promise.resolve({ providerMessageId: `fake.${randomUUID()}` });
      },
    };
    const result = await sweepScheduledMessages({
      db,
      channel,
      alert: vi.fn(),
      now: NOW,
      onlyTenantId: tenantId,
    });
    expect(result.sent).toBe(1);
    expect(sentVia).toEqual([`${NAME}:Sessão|04/01/2027`]);
  });
});
