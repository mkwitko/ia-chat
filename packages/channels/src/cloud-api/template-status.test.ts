import { describe, expect, it, vi } from 'vitest';
import { createBusinessClient } from './signup.ts';
import { parseTemplateStatusChanges } from './template-status.ts';

const webhook = (value: object, field = 'message_template_status_update') =>
  Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [{ id: 'waba-1', changes: [{ field, value }] }],
    }),
  );

describe('template status webhook', () => {
  it('reads the WABA, name, event and reason', () => {
    const body = webhook({
      event: 'REJECTED',
      message_template_name: 'agendamento_confirmado_v2',
      reason: 'PROMOTIONAL',
    });
    expect(parseTemplateStatusChanges(body)).toEqual([
      {
        wabaId: 'waba-1',
        name: 'agendamento_confirmado_v2',
        event: 'REJECTED',
        reason: 'PROMOTIONAL',
      },
    ]);
  });

  it('skips other fields and malformed values', () => {
    expect(
      parseTemplateStatusChanges(
        webhook({ event: 'APPROVED', message_template_name: 'x' }, 'messages'),
      ),
    ).toEqual([]);
    expect(parseTemplateStatusChanges(webhook({ nothing: true }))).toEqual([]);
  });
});

describe('business client templates', () => {
  const reply = (payload: object) =>
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(payload), { status: 200 })));

  it('returns the id and status of a created template and deletes by name', async () => {
    const fetchMock = reply({ id: 123, status: 'PENDING', category: 'UTILITY' });
    const client = createBusinessClient({ accessToken: 't', fetch: fetchMock });
    const created = await client.createTemplate('waba-1', {
      name: 'a_v2',
      language: 'pt_BR',
      body: 'x {{1}} y',
      example: ['e'],
    });
    expect(created).toEqual({ id: '123', status: 'PENDING' });
    await client.deleteTemplate('waba-1', 'a_v2');
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toContain('waba-1/message_templates?name=a_v2');
    expect(init.method).toBe('DELETE');
  });

  it('lists bodies and reads one status', async () => {
    const list = reply({
      data: [
        {
          id: '1',
          name: 'a',
          language: 'pt_BR',
          status: 'APPROVED',
          components: [{ type: 'BODY', text: 'oi' }],
        },
      ],
    });
    expect(await createBusinessClient({ accessToken: 't', fetch: list }).templates('w')).toEqual([
      { id: '1', name: 'a', language: 'pt_BR', status: 'APPROVED', body: 'oi' },
    ]);
    const info = reply({ status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' });
    expect(await createBusinessClient({ accessToken: 't', fetch: info }).templateInfo('1')).toEqual(
      {
        status: 'REJECTED',
        reason: 'INVALID_FORMAT',
      },
    );
  });
});
