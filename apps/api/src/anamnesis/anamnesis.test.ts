import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../auth/access.ts';
import {
  createTenant,
  joinAs,
  signUpVerified,
  startTestApp,
  type TestContext,
} from '../test-support.ts';

// H-81: the questionnaire (off by default), the public link (single use, expires) and the
// answers (encrypted, owner and professional only, audited, erased on request).

const SETTINGS = '/api/assistant/anamnesis';
const QUESTIONS = [
  { text: 'O que trouxe você até aqui?', kind: 'text', options: [], enabled: true },
  { text: 'Usa algum remédio?', kind: 'yes_no', options: [], enabled: true },
  { text: 'Pergunta desligada', kind: 'text', options: [], enabled: false },
];
const ANSWER = 'Dor nas costas há duas semanas (fictício)';
let ctx: TestContext;
let owner: string;
let receptionist: string;
let tenantId: string;
let contactId: string;

beforeAll(async () => {
  ctx = await startTestApp();
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  receptionist = await joinAs(ctx, { ownerCookie: owner, tenantId, role: Role.receptionist });
  const contact = await ctx.db.withTenant(tenantId, (tx) =>
    tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Pessoa Fictícia' } }),
  );
  contactId = contact.id;
});
afterAll(() => ctx.app.close());

type Method = 'GET' | 'PUT' | 'POST' | 'DELETE';
interface Extra {
  cookie?: string;
  payload?: object;
}
const call = (method: Method, url: string, { cookie, payload }: Extra = {}) =>
  ctx.app.inject({
    method,
    url,
    ...(cookie ? { headers: { cookie } } : {}),
    ...(payload ? { payload } : {}),
  });
const customer = (suffix = '') => `/api/customers/${contactId}/anamnesis${suffix}`;
const tokenOf = (url: string) => url.split('#').pop() ?? '';
const view = (url: string) =>
  call('POST', '/api/anamnesis/view', { payload: { token: tokenOf(url) } });
const answer = (url: string, answers: (string | null)[]) =>
  call('POST', '/api/anamnesis/answers', { payload: { token: tokenOf(url), answers } });
const forms = () => ctx.db.withTenant(tenantId, (tx) => tx.anamnesisForm.findMany());

describe('questionnaire settings', () => {
  it('starts off, with no link possible', async () => {
    expect((await call('GET', SETTINGS, { cookie: owner })).json()).toMatchObject({
      enabled: false,
    });
    expect((await call('POST', customer('/link'), { cookie: owner })).statusCode).toBe(409);
  });

  it('saves questions and when it runs; the receptionist only reads', async () => {
    const body = { enabled: true, trigger: 'after_first_booking', questions: QUESTIONS };
    expect((await call('PUT', SETTINGS, { cookie: receptionist, payload: body })).statusCode).toBe(
      403,
    );
    expect((await call('PUT', SETTINGS, { cookie: owner, payload: body })).statusCode).toBe(200);
    expect((await call('GET', SETTINGS, { cookie: receptionist })).json()).toMatchObject(body);
  });

  it('refuses a single choice without options', async () => {
    const bad = [{ text: 'Qual?', kind: 'choice', options: [], enabled: true }];
    const body = { enabled: true, trigger: 'link_only', questions: bad };
    expect((await call('PUT', SETTINGS, { cookie: owner, payload: body })).statusCode).toBe(400);
  });
});

describe('public link', () => {
  let url = '';

  it('only the owner or the professional makes a link', async () => {
    expect((await call('POST', customer('/link'), { cookie: receptionist })).statusCode).toBe(403);
    const made = await call('POST', customer('/link'), { cookie: owner });
    expect(made.statusCode).toBe(200);
    url = made.json<{ url: string }>().url;
    expect(url).toContain('/anamnese#');
  });

  it('shows only the questions that are on, without asking for login', async () => {
    const page = await view(url);
    expect(page.statusCode).toBe(200);
    expect(page.json<{ questions: unknown[] }>().questions).toHaveLength(2);
  });

  it('refuses an answer outside the options and a forged token', async () => {
    expect((await answer(url, [ANSWER, 'talvez'])).statusCode).toBe(400);
    expect((await view(`#${tenantId}.${'a'.repeat(32)}`)).statusCode).toBe(404);
  });

  it('stores the answers encrypted, once', async () => {
    const sent = await answer(url, [ANSWER, null]);
    expect(sent.statusCode).toBe(200);
    const [row] = await forms();
    expect(row?.answers).toBeTruthy();
    expect(row?.answers).not.toContain('costas');
    expect((await answer(url, [null, null])).statusCode).toBe(410);
  });

  it('an expired link is closed', async () => {
    const made = await call('POST', customer('/link'), { cookie: owner });
    const expired = made.json<{ url: string }>().url;
    await ctx.db.withTenant(tenantId, (tx) =>
      tx.anamnesisForm.updateMany({
        where: { answeredAt: null },
        data: { expiresAt: new Date(0) },
      }),
    );
    expect((await answer(expired, [null, null])).statusCode).toBe(410);
  });
});

describe('answers on the client page', () => {
  it('the owner reads them, the read is audited without content, the receptionist cannot', async () => {
    expect((await call('GET', customer(), { cookie: receptionist })).statusCode).toBe(403);
    const read = await call('GET', customer(), { cookie: owner });
    const answered = read
      .json<{ forms: { answers: unknown }[] }>()
      .forms.filter((form) => form.answers);
    expect(answered[0]?.answers).toEqual([{ question: QUESTIONS[0]?.text, answer: ANSWER }]);
    const audit = await ctx.db.withTenant(tenantId, (tx) =>
      tx.auditLog.findMany({ where: { entity: 'anamnesis_form', action: 'read' } }),
    );
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain('costas');
  });

  it('are erased one by one and with the data-subject request', async () => {
    const [first] = await forms();
    expect(
      (await call('DELETE', customer(`/${first?.id ?? ''}`), { cookie: owner })).statusCode,
    ).toBe(204);
    expect(await forms()).toHaveLength(1);
    await call('DELETE', `/api/customers/${contactId}/messages`, { cookie: owner });
    expect(await forms()).toHaveLength(0);
  });
});
