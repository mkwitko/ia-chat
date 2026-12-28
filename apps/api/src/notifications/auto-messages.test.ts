import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-212: own texts of the automatic messages inside the 24 h window.

const PATH = '/api/notifications/auto-messages';
const UNPROCESSABLE = 422;

interface Message {
  kind: string;
  custom: string | null;
  defaultText: string;
  outsideText: string | null;
  buttons: string[] | null;
}
interface View {
  messages: Message[];
}

let ctx: TestContext;
let owner: string;
let tenantId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
});
afterAll(() => ctx.app.close());

const call = (method: 'GET' | 'PUT', payload?: object, cookie = owner) =>
  ctx.app.inject({ method, url: PATH, headers: { cookie }, ...(payload ? { payload } : {}) });
const of = (view: View, kind: string) => view.messages.find((item) => item.kind === kind);

describe('auto messages', () => {
  it('lists every message with its template outside the window and its buttons', async () => {
    const view = (await call('GET')).json<View>();
    expect(view.messages.map((item) => item.kind)).toContain('confirmation');
    expect(of(view, 'reminder')?.buttons).toEqual(['Confirmar', 'Remarcar']);
    expect(of(view, 'reminder')?.outsideText).toContain('Lembrete');
    expect(of(view, 'reminderNear')?.outsideText).toBeNull();
    expect(of(view, 'confirmation')?.custom).toBeNull();
  });

  it('saves an own text, audits it, and restores the default with null', async () => {
    const saved = await call('PUT', { kind: 'confirmation', text: 'Oi {nome}, {servico} {data}.' });
    expect(saved.statusCode).toBe(200);
    expect(of(saved.json<View>(), 'confirmation')?.custom).toBe('Oi {nome}, {servico} {data}.');
    const audits = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'auto_messages' } }),
    );
    expect(audits).toHaveLength(1);
    const reset = await call('PUT', { kind: 'confirmation', text: null });
    expect(of(reset.json<View>(), 'confirmation')?.custom).toBeNull();
  });

  it('gives existing clients the common text until they have their own (H-281)', async () => {
    const common = 'Oi {nome}, em {local}.';
    const view = (await call('PUT', { kind: 'reminderNear', text: common })).json<View>();
    expect(of(view, 'reminderNearReturning')).toMatchObject({ custom: null, defaultText: common });
    const own = 'Oi {nome}, em {endereco}.';
    const saved = await call('PUT', { kind: 'reminderNearReturning', text: own });
    expect(of(saved.json<View>(), 'reminderNearReturning')?.custom).toBe(own);
    expect(of(saved.json<View>(), 'reminderNear')?.custom).toBe(common);
  });

  it('answers 422 for an unknown placeholder, a link, a long text or an empty one', async () => {
    for (const text of ['Oi {cpf}', 'veja https://x.com', 'a'.repeat(601), '  ']) {
      const refused = await call('PUT', { kind: 'confirmation', text });
      expect(refused.statusCode).toBe(UNPROCESSABLE);
      expect(refused.json<{ error: string }>().error).toBe('invalid_text');
    }
    expect((await call('PUT', { kind: 'nope', text: 'x' })).statusCode).toBe(400);
  });

  it('lets the receptionist read but not change', async () => {
    const receptionist = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.receptionist,
    });
    expect((await call('GET', undefined, receptionist)).statusCode).toBe(200);
    expect((await call('PUT', { kind: 'reminder', text: 'x' }, receptionist)).statusCode).toBe(403);
  });

  it('lets the professional change it', async () => {
    const professional = await joinAs(ctx, {
      ownerCookie: owner,
      tenantId,
      role: Role.professional,
    });
    expect(
      (await call('PUT', { kind: 'reminder', text: 'Oi {nome}' }, professional)).statusCode,
    ).toBe(200);
  });
});
