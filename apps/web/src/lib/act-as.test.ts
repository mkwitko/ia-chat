import { afterEach, describe, expect, it, vi } from 'vitest';
import { withActAs } from './act-as';

const MEDIA = '/api/conversations/c/messages/m/media';
const TENANT = '0190a000-0000-7000-8000-000000000001';

function stubStorage(value: string | null) {
  vi.stubGlobal('sessionStorage', { getItem: () => value });
}

describe('withActAs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leaves the link alone for the client itself', () => {
    stubStorage(null);
    expect(withActAs(MEDIA)).toBe(MEDIA);
  });

  it('carries the tenant in the query when the operator is acting', () => {
    stubStorage(JSON.stringify({ tenantId: TENANT, name: 'Teste' }));
    expect(withActAs(MEDIA)).toBe(`${MEDIA}?actAs=${TENANT}`);
    expect(withActAs(`${MEDIA}?x=1`)).toBe(`${MEDIA}?x=1&actAs=${TENANT}`);
  });
});
