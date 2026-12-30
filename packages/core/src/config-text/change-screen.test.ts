import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { changeLink } from './change-screen.ts';
import type { Change } from './change.ts';
import { BLANK_CLIENT, EMPTY_ACCOUNT } from './fixture.ts';
import { SCREEN_LINK } from './screens.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const ROUTES = new URL('../../../../apps/web/src/routes.ts', import.meta.url);

describe('where each change shows up (H-280)', () => {
  it.each([
    [{ kind: 'playbook_add', text: 'Seja breve.' }, 'playbook'],
    [{ kind: 'setting', key: 'insurances', value: 'Nenhum' }, 'area'],
    [{ kind: 'setting', key: 'reminders', value: '120' }, 'auto_messages'],
    [{ kind: 'feature', feature: 'daily_summary', enabled: true }, 'notifications'],
    [{ kind: 'on_request', weekday: 6, date: null, enabled: true }, 'hours'],
    [{ kind: 'on_request', weekday: null, date: '2027-01-09', enabled: true }, 'time_off'],
    [{ kind: 'profile', field: 'cancel_notice_minutes', value: '120' }, 'payments'],
    [{ kind: 'remove', what: 'discount', target: ID }, 'discounts'],
    [{ kind: 'client_mark', contactId: ID, returning: true }, 'customers'],
  ] as const satisfies [Change, keyof typeof SCREEN_LINK][])('%j', (change, screen) => {
    expect(changeLink(change, EMPTY_ACCOUNT)).toBe(SCREEN_LINK[screen]);
  });

  it('a change in one client opens that client', () => {
    const change = { kind: 'client_edit', contactId: ID, field: 'name', value: 'Ana' } as const;
    const clients = [{ ...BLANK_CLIENT, id: ID, name: 'Ana Fictícia', phone: null }];
    const link = { label: 'Ficha de Ana Fictícia', to: `/clientes/${ID}` };
    expect(changeLink(change, { ...EMPTY_ACCOUNT, clients })).toEqual(link);
  });

  it('every address is a route of the panel', () => {
    expect(existsSync(ROUTES)).toBe(true);
    const routes = readFileSync(ROUTES, 'utf8');
    for (const { to } of Object.values(SCREEN_LINK)) expect(routes).toContain(`'${to}'`);
  });
});
