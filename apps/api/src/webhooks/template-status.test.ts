import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestContext } from '../test-support.ts';
import { WHATSAPP_WEBHOOK_PATH } from './whatsapp.ts';

// H-214: the template status field is routed by WABA and moves the sending to the new version.

const APP_SECRET = 'segredo-do-app-de-teste';
const WABA = `waba-${randomUUID()}`;
const NAME = 'agendamento_confirmado_v2';
let ctx: TestContext;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, {
    env: { META_APP_SECRET: APP_SECRET, META_VERIFY_TOKEN: 'v' },
    enqueueInbound: () => Promise.resolve(),
  });
  tenantId = (
    await ctx.db.client.tenant.create({
      data: { name: 'Modelo (fictício)', slug: `tpl-${randomUUID()}` },
    })
  ).id;
  const channel = await ctx.db.withTenant(tenantId, (tx) =>
    tx.channel.create({ data: { tenantId, kind: 'cloud_api', wabaId: WABA } }),
  );
  await ctx.db.client.channelRoute.create({
    data: { accountId: WABA, tenantId, channelId: channel.id },
  });
  await ctx.db.withTenant(tenantId, (tx) =>
    tx.messageTemplateVersion.create({
      data: {
        tenantId,
        baseName: 'agendamento_confirmado',
        version: 2,
        name: NAME,
        language: 'pt_BR',
        body: 'x {{1}} y z',
        params: ['data'],
        source: 'user',
      },
    }),
  );
});
afterAll(() => ctx.app.close());

const post = (event: string, reason?: string) => {
  const body = Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: WABA,
          changes: [
            {
              field: 'message_template_status_update',
              value: { event, message_template_name: NAME, reason },
            },
          ],
        },
      ],
    }),
  );
  return ctx.app.inject({
    method: 'POST',
    url: WHATSAPP_WEBHOOK_PATH,
    payload: body,
    headers: {
      'content-type': 'application/json',
      'x-hub-signature-256': `sha256=${createHmac('sha256', APP_SECRET).update(body).digest('hex')}`,
    },
  });
};
const row = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.messageTemplateVersion.findFirstOrThrow({ where: { name: NAME } }),
  );

describe('template status webhook', () => {
  it('stores a rejection without activating', async () => {
    expect((await post('REJECTED', 'INVALID_FORMAT')).statusCode).toBe(200);
    expect(await row()).toMatchObject({
      status: 'rejected',
      rejectionReason: 'INVALID_FORMAT',
      active: false,
    });
  });

  it('an approval makes the version the active one', async () => {
    await post('APPROVED', 'NONE');
    expect(await row()).toMatchObject({ status: 'approved', active: true, rejectionReason: null });
  });

  it('ignores a WABA that has no channel', async () => {
    const body = Buffer.from(
      JSON.stringify({
        object: 'x',
        entry: [
          {
            id: 'desconhecida',
            changes: [
              {
                field: 'message_template_status_update',
                value: { event: 'APPROVED', message_template_name: NAME },
              },
            ],
          },
        ],
      }),
    );
    const response = await ctx.app.inject({
      method: 'POST',
      url: WHATSAPP_WEBHOOK_PATH,
      payload: body,
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': `sha256=${createHmac('sha256', APP_SECRET).update(body).digest('hex')}`,
      },
    });
    expect(response.statusCode).toBe(200);
  });
});
