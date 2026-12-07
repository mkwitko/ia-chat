import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { SessionChargeStatus } from '../../generated/prisma/enums.ts';
import { adjustPackage } from '../packages/adjust.ts';
import { contactPackages } from '../packages/balance.ts';
import { createDb, type Tx } from '../index.ts';
import {
  cancelCharge,
  ChargeOutcome,
  createSessionCharge,
  listPendingCharges,
  settleCharge,
  unsettleCharge,
} from './charges.ts';

// H-107: "Recebi" marks a charge paid; a package charge creates the client's package; the undo
// takes it back while no session was used; a cancelled charge cannot be paid.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const NOW = new Date('2027-01-20T12:00:00Z');
const SESSION_CENTS = 25_000;
const PACKAGE_CENTS = 79_000;
const PACKAGE_SESSIONS = 4;

let tenantId = '';
let contactId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Cobranças (fictício)', slug: `ch-${randomUUID()}` },
  });
  tenantId = tenant.id;
  contactId = await db.withTenant(tenantId, async (tx) => {
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: 'Cliente Fictício' },
    });
    return contact.id;
  });
});

const inTenant = <T>(fn: (tx: Tx) => Promise<T>) => db.withTenant(tenantId, fn);

const packageCharge = () =>
  inTenant((tx) =>
    createSessionCharge(tx, {
      tenantId,
      contactId,
      description: 'Pacote de 4 sessões',
      amountCents: PACKAGE_CENTS,
      packageSessions: PACKAGE_SESSIONS,
    }),
  );

describe('session charges (H-107)', () => {
  it('lists pending charges and marks a session charge paid once', async () => {
    const charge = await inTenant((tx) =>
      createSessionCharge(tx, {
        tenantId,
        contactId,
        description: 'Sessão',
        amountCents: SESSION_CENTS,
      }),
    );
    expect(await inTenant(listPendingCharges)).toHaveLength(1);
    const settle = () =>
      inTenant((tx) => settleCharge(tx, { tenantId, chargeId: charge.id, now: NOW }));
    expect(await settle()).toBe(ChargeOutcome.ok);
    expect(await settle()).toBe(ChargeOutcome.ok);
    expect(await inTenant(listPendingCharges)).toHaveLength(0);
    expect(await inTenant((tx) => contactPackages(tx, contactId))).toHaveLength(0);
  });

  it('a paid package charge creates the package, and the undo removes it', async () => {
    const charge = await packageCharge();
    await inTenant((tx) => settleCharge(tx, { tenantId, chargeId: charge.id, now: NOW }));
    const [created] = await inTenant((tx) => contactPackages(tx, contactId));
    expect(created).toMatchObject({ sessions: PACKAGE_SESSIONS, paid: true, remaining: 4 });
    expect(await inTenant((tx) => unsettleCharge(tx, charge.id))).toBe(ChargeOutcome.ok);
    expect(await inTenant((tx) => contactPackages(tx, contactId))).toHaveLength(0);
    const again = await inTenant((tx) =>
      tx.sessionCharge.findUniqueOrThrow({ where: { id: charge.id } }),
    );
    expect(again.status).toBe(SessionChargeStatus.pending);
  });

  it('refuses to undo once a session of the package was used', async () => {
    const charge = await packageCharge();
    await inTenant((tx) => settleCharge(tx, { tenantId, chargeId: charge.id, now: NOW }));
    const [created] = await inTenant((tx) => contactPackages(tx, contactId));
    await inTenant((tx) =>
      adjustPackage(tx, { packageId: created?.id ?? '', delta: 1, reason: 'courtesy' }),
    );
    expect(await inTenant((tx) => unsettleCharge(tx, charge.id))).toBe(ChargeOutcome.inUse);
    expect(await inTenant((tx) => contactPackages(tx, contactId))).toHaveLength(1);
  });

  it('a cancelled charge cannot be paid', async () => {
    const charge = await packageCharge();
    expect(await inTenant((tx) => cancelCharge(tx, charge.id))).toBe(ChargeOutcome.ok);
    expect(
      await inTenant((tx) => settleCharge(tx, { tenantId, chargeId: charge.id, now: NOW })),
    ).toBe(ChargeOutcome.cancelled);
  });
});
