import { Role } from '../auth/access.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-291: a template goes from the options to the card to the real route, with no model configured.
// Fictitious data.

const BASE = '/api/config-by-text';
const SERVICE = 'Consulta';
const OFF_DAY = '2027-03-10';
let ctx: TestContext;
let cookie: string;
let tenantId: string;

interface Card {
  changes: { change: object; title: string; before: string; after: string }[];
}
interface Options {
  services: { id: string; name: string; priceCents: number }[];
  switches: { key: string; on: boolean }[];
  professionals: { rules: { weekday: number; start: string; end: string }[] }[];
  timeOffs: { id: string }[];
  packages: { name: string; priceCents: number }[];
  discounts: { id: string; active: boolean }[];
}

beforeAll(async () => {
  ctx = await startTestApp();
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await ctx.db.withTenant(tenantId, async (tx) => {
    await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.tenant.update({ where: { id: tenantId }, data: { plan: 'pro' } });
  });
});
afterAll(() => ctx.app.close());

const post = (path: string, changes: object[], as = cookie) =>
  ctx.app.inject({
    method: 'POST',
    url: `${BASE}${path}`,
    headers: { cookie: as },
    payload: { changes },
  });
const options = async () =>
  (
    await ctx.app.inject({ method: 'GET', url: `${BASE}/options`, headers: { cookie } })
  ).json<Options>();
/** Prepares the card and applies exactly what it carries, as the panel does. */
async function use(...changes: object[]) {
  const card = (await post('/preview', changes)).json<Card>();
  const applied = await post(
    '/apply',
    card.changes.map((one) => one.change),
  );
  expect(applied.json()).toEqual({ applied: card.changes.length });
  return card;
}

describe('templates of the settings chat', () => {
  it('registers a service, a package and a discount, then changes them', async () => {
    await use({ kind: 'service_add', name: SERVICE, priceCents: 18_000, durationMinutes: 60 });
    await use({ kind: 'package_add', name: 'Pacote 10', sessions: 10, priceCents: 150_000 });
    const discount = { serviceId: null, discount: 'percent', value: 10, condition: null };
    await use({ kind: 'discount_add', ...discount });
    const before = await options();
    const serviceId = before.services.find((one) => one.name === SERVICE)?.id;
    await use(
      { kind: 'service', serviceId, priceCents: 20_000 },
      { kind: 'edit', field: 'packagePrice', target: 'Pacote 10', value: '160000' },
      { kind: 'edit', field: 'discountActive', target: before.discounts[0]?.id, value: 'off' },
    );
    const after = await options();
    expect(after.services.find((one) => one.id === serviceId)?.priceCents).toBe(20_000);
    expect(after.packages).toEqual([{ name: 'Pacote 10', priceCents: 160_000, sessions: 10 }]);
    expect(after.discounts[0]?.active).toBe(false);
  });

  it('sets the hours of two days at once, closes one, and marks a day off', async () => {
    const windows = [
      { start: '08:00', end: '12:00' },
      { start: '13:00', end: '17:00' },
    ];
    const day = (weekday: number, open = windows) => ({
      kind: 'availability',
      weekday,
      windows: open,
    });
    await use(day(1), day(2));
    await use(day(2, []));
    await use({ kind: 'time_off', fromDay: OFF_DAY, toDay: OFF_DAY });
    const now = await options();
    expect(now.professionals[0]?.rules.map((one) => one.weekday)).toEqual([1, 1]);
    const [off] = now.timeOffs;
    await use({ kind: 'remove', what: 'time_off', target: off?.id });
    expect((await options()).timeOffs).toEqual([]);
  });

  it('turns every message off in one card', async () => {
    const { switches } = await options();
    const changes = switches.map(({ key }) =>
      key.endsWith('On')
        ? { kind: 'setting', key, value: 'off' }
        : { kind: 'feature', feature: key, enabled: false },
    );
    const card = await use(...changes);
    expect(card.changes).toHaveLength(switches.filter((one) => one.on).length);
    expect((await options()).switches.some((one) => one.on)).toBe(false);
  });

  it('prepares nothing by itself, and says why it cannot', async () => {
    const text = { kind: 'message', key: 'noShow', text: 'Sentimos sua falta, {nome}!' };
    expect((await post('/preview', [text])).json<Card>().changes).toHaveLength(1);
    expect((await post('/preview', [text])).json<Card>().changes[0]?.before).not.toContain(
      'falta, {nome}!',
    );
    const refused = await post('/preview', [{ ...text, text: 'Veja https://exemplo.test' }]);
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({ reason: 'link' });
  });

  it('is for the owner only', async () => {
    const other = await joinAs(ctx, { ownerCookie: cookie, tenantId, role: Role.receptionist });
    expect(
      (await post('/preview', [{ kind: 'near_visits', enabled: true }], other)).statusCode,
    ).toBe(403);
  });
});
