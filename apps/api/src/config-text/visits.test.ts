import { randomUUID } from 'node:crypto';
import { dbUsageStore } from '@app/ai';
import { AppointmentStatus, createDb } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BLANK_CHANGE } from '../../../../packages/core/src/config-text/fixture.ts';
import { fakeGateway, type Step } from '../simulator/fake-gateway.ts';
import {
  createTenant,
  grantAi,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-287: the agenda from the chat, through the real routes. Fictitious data.

const CHAT = '/api/config-by-text/chat';
const APPLY = '/api/config-by-text/apply';
const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const LOCAL_HOURS = 3;
/** Days ahead on São Paulo's calendar. */
const localDay = (ahead: number): string =>
  new Date(Date.now() - LOCAL_HOURS * HOUR_MS + ahead * DAY_MS).toISOString().slice(0, 10);
const DAY = localDay(5);
const NEXT = localDay(6);
const ANA = 'Ana Fictícia';
const steps: Step[] = [];
let ctx: TestContext;
let cookie: string;
let tenantId: string;
let prompts: () => string;

interface Reply {
  reply: string;
  changes: { change: object; title: string; after: string; link: { to: string } }[];
  lists: { title: string; lines: string[] }[];
}
const post = (url: string, payload: object) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const say = async (text: string, changes: object[], look: object | null = null) => {
  const raw = changes.map((change) => ({ ...BLANK_CHANGE, ...change }));
  steps.push({ text: JSON.stringify({ reply: 'Confira.', changes: raw, look, screens: [] }) });
  return (await post(CHAT, { messages: [{ role: 'owner', text }] })).json<Reply>();
};
const apply = async ({ changes }: Reply) =>
  (await post(APPLY, { changes: changes.map(({ change }) => change) })).json<object>();
const live = () =>
  ctx.db.withTenant(tenantId, (tx) =>
    tx.appointment.findMany({
      where: { status: { not: AppointmentStatus.cancelled } },
      include: { contact: true },
      orderBy: { startsAt: 'asc' },
    }),
  );

beforeAll(async () => {
  const fake = fakeGateway(steps, dbUsageStore(createDb(process.env.DATABASE_URL ?? '')));
  prompts = () => JSON.stringify(fake);
  ctx = await startTestApp(undefined, { simulatorGateway: fake.gateway });
  cookie = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, cookie);
  await grantAi(ctx, tenantId);
  await ctx.db.withTenant(tenantId, async (tx) => {
    const { id } = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    const service = await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 20_000 },
    });
    await tx.professionalService.createMany({
      data: [{ tenantId, professionalId: id, serviceId: service.id }],
      skipDuplicates: true,
    });
    const phoneE164 = '+5511900001111';
    await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: ANA, phoneE164 },
    });
  });
  const rules = ALL_WEEK.map((weekday) => ({ weekday, start: '09:00', end: '18:00' }));
  await ctx.app.inject({
    method: 'PUT',
    url: '/api/availability',
    headers: { cookie },
    payload: { rules },
  });
});
afterAll(() => ctx.app.close());

describe('the agenda from the chat', () => {
  it('books, and applying twice books once', async () => {
    const book = { kind: 'visit_book', clients: ['ana'], toDay: DAY, toTime: '10:00' };
    const answer = await say('marca a ana às 10:00', [book]);
    expect(answer.changes[0]?.after).toContain('às 10:00, Sessão');
    expect(answer.changes[0]?.link.to).toBe(`/agenda?dia=${DAY}`);
    expect(await live()).toHaveLength(0);
    expect(await apply(answer)).toEqual({ applied: 1 });
    expect(await apply(answer)).toEqual({ applied: 1 });
    expect(await live()).toHaveLength(1);
  });

  it('a taken time gets the free ones instead of a card', async () => {
    const newPhone = '11900008888';
    const carla = { kind: 'visit_book', clients: ['Carla'], newPhone, toDay: DAY };
    const answer = await say('marca a carla (11) 90000-8888 às 10:00', [
      { ...carla, toTime: '10:00' },
    ]);
    expect(answer.changes).toEqual([]);
    expect(answer.reply).toContain('10:00 não está livre');
    expect(answer.reply).toContain('14:00');
    const ok = await say('marca a carla (11) 90000-8888 às 14:00', [{ ...carla, toTime: '14:00' }]);
    expect(await apply(ok)).toEqual({ applied: 1 });
    expect((await live()).map(({ contact }) => contact.name)).toEqual([ANA, 'Carla']);
  });

  it('a time taken after the card says so', async () => {
    const move = { kind: 'visit_move', clients: ['Carla'], toTime: '16:00' };
    const answer = await say('passa a carla para 16:00', [move]);
    const other = { kind: 'visit_move', clients: ['Ana'], toTime: '16:00' };
    expect(await apply(await say('passa a ana para 16:00', [other]))).toEqual({ applied: 1 });
    expect(await apply(answer)).toMatchObject({ applied: 0, error: 'time_taken' });
  });

  it('moves to another day, shows the day, cancels', async () => {
    const move = { kind: 'visit_move', clients: ['Ana'], toDay: NEXT, toTime: '11:00' };
    expect(await apply(await say('passa a ana', [move]))).toEqual({ applied: 1 });
    const look = { at: 'booked', fromDay: NEXT, toDay: NEXT, serviceId: null };
    const { lists, reply } = await say('quem vem?', [], look);
    expect(lists[0]?.lines).toEqual([`11:00 · ${ANA} · Sessão`]);
    expect(reply).not.toContain(ANA);
    const all = await say('cancela tudo', [{ kind: 'visit_cancel', fromDay: NEXT }]);
    expect(await apply(all)).toEqual({ applied: 1 });
    expect(await live()).toHaveLength(1);
  });

  it('marks who came once the time has started', async () => {
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.appointment.updateMany({
        where: { contact: { name: 'Carla' }, status: { not: AppointmentStatus.cancelled } },
        data: {
          startsAt: new Date(Date.now() - 2 * HOUR_MS),
          endsAt: new Date(Date.now() - HOUR_MS),
        },
      }),
    );
    const mark = { kind: 'visit_mark', clients: ['Carla'], enabled: false };
    expect(await apply(await say('a carla faltou', [mark]))).toEqual({ applied: 1 });
    expect((await live())[0]?.status).toBe(AppointmentStatus.no_show);
  });

  it('who is booked never goes to the model', () => {
    expect(prompts()).toContain('marca a ana');
    expect(prompts()).not.toContain(ANA);
  });
});
