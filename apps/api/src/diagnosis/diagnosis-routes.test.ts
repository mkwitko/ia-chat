import { DiagnosisKind, DiagnosisSeverity, syncDiagnoses } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTenant,
  signUpVerified,
  startTestApp,
  uniqueEmail,
  type TestContext,
} from '../test-support.ts';

// H-175, H-176: the professional reads their own findings; the operator reads counts and kinds
// across tenants (RN-35) and never the detail.

const operatorEmail = uniqueEmail();
const FORBIDDEN = 403;
const UNAUTHORIZED = 401;
const APPOINTMENT = '0192f5a0-1b2c-7d3e-8f40-123456789abc';
// 2027-01-05 02:00 UTC is still the evening of the 4th in Sao Paulo.
const SLOT = new Date('2027-01-05T02:00:00Z');
const SLOT_DAY = '2027-01-04';
const SECRET = 'segredo-que-nao-pode-vazar';

let ctx: TestContext;
let owner: string;
let tenantId: string;
let other: string;
let operator: string;

beforeAll(async () => {
  ctx = await startTestApp(undefined, { env: { OPERATOR_EMAILS: operatorEmail } });
  owner = await signUpVerified(ctx);
  tenantId = await createTenant(ctx, owner);
  other = await signUpVerified(ctx);
  operator = await signUpVerified(ctx, operatorEmail);
  const now = new Date();
  const detail = {
    code: 'event_missing',
    appointmentId: APPOINTMENT,
    startsAt: SLOT.toISOString(),
  };
  await ctx.db.withTenant(tenantId, (tx) =>
    syncDiagnoses(tx, {
      tenantId,
      kinds: [DiagnosisKind.calendar_divergence, DiagnosisKind.tool_errors],
      now,
      findings: [
        {
          kind: DiagnosisKind.calendar_divergence,
          subject: `event_missing:${APPOINTMENT}`,
          severity: DiagnosisSeverity.critical,
          detail,
        },
        {
          kind: DiagnosisKind.tool_errors,
          subject: 'agendar',
          severity: DiagnosisSeverity.warning,
          detail: { failed: 8, total: 20, note: SECRET },
        },
      ],
    }),
  );
});
afterAll(() => ctx.app.close());

const get = (url: string, cookie: string) =>
  ctx.app.inject({ method: 'GET', url, headers: { cookie } });

interface Item {
  kind: string;
  severity: string;
  code: string | null;
  appointmentId: string | null;
  day: string | null;
}

describe('GET /api/diagnoses (professional)', () => {
  it('lists the tenant own active findings, the most serious first, with no detail', async () => {
    const response = await get('/api/diagnoses', owner);
    const { items } = response.json<{ items: Item[] }>();
    expect(items.map((item) => item.kind)).toEqual([
      DiagnosisKind.calendar_divergence,
      DiagnosisKind.tool_errors,
    ]);
    expect(items[0]).toMatchObject({
      code: 'event_missing',
      appointmentId: APPOINTMENT,
      day: SLOT_DAY,
    });
    expect(items[1]).toMatchObject({ code: null, appointmentId: null });
    expect(response.body).not.toContain(SECRET);
  });

  it("never shows another tenant's findings", async () => {
    const { items } = (await get('/api/diagnoses', other)).json<{ items: Item[] }>();
    expect(items).toEqual([]);
  });

  it('asks for a session', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/diagnoses' });
    expect(response.statusCode).toBe(UNAUTHORIZED);
  });
});

describe('GET /api/operator/diagnoses', () => {
  it('lists tenant, kind, severity and count only, the most serious first', async () => {
    const response = await get('/api/operator/diagnoses', operator);
    const { items } = response.json<{
      items: { tenantId: string; kind: string; count: number; severity: string }[];
    }>();
    const mine = items.filter((item) => item.tenantId === tenantId);
    expect(mine).toMatchObject([
      { kind: DiagnosisKind.calendar_divergence, count: 1, severity: DiagnosisSeverity.critical },
      { kind: DiagnosisKind.tool_errors, count: 1, severity: DiagnosisSeverity.warning },
    ]);
    expect(response.body).not.toContain(SECRET);
    expect(response.body).not.toContain(APPOINTMENT);
  });

  it('is closed to anyone who is not an operator', async () => {
    expect((await get('/api/operator/diagnoses', owner)).statusCode).toBe(FORBIDDEN);
  });
});
