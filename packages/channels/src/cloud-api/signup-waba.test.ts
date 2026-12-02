import { describe, expect, it } from 'vitest';
import { grantedWabaIds } from './signup-waba.ts';

const fakeFetch = (body: unknown) =>
  (() =>
    Promise.resolve(
      new Response(JSON.stringify(body), { status: 200 }),
    )) as unknown as typeof fetch;

describe('grantedWabaIds', () => {
  it('reads the WABA ids of the management grant', async () => {
    const fetch = fakeFetch({
      data: {
        granular_scopes: [
          { scope: 'whatsapp_business_messaging', target_ids: ['999'] },
          { scope: 'whatsapp_business_management', target_ids: ['2781941212203312'] },
        ],
      },
    });
    const ids = await grantedWabaIds({ appId: 'a', appSecret: 's', token: 't', fetch });
    expect(ids).toEqual(['2781941212203312']);
  });

  it('is empty when the token has no management grant', async () => {
    const fetch = fakeFetch({ data: {} });
    expect(await grantedWabaIds({ appId: 'a', appSecret: 's', token: 't', fetch })).toEqual([]);
  });
});
