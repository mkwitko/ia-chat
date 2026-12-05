import { businessProfileSchema } from '@app/core';
import { createDb } from '@app/db';
import { Toggle } from '@app/ai/lab';
import { afterAll, describe, expect, it } from 'vitest';
import { LAB_CELLS, labCellId, LabProfile } from './cell.ts';
import { BATTERY_CLINIC, clinicOf, PILOT_CLINIC, pilotFacts } from './clinic.ts';
import { LAB_DB_ENV, labDatabaseUrl } from './guard.ts';
import { cellFacts } from './judge-input.ts';
import { PILOT_CELLS, planJobs } from './plan.ts';
import { seedCell } from './seed-cell.ts';
import { PILOT_PERSONAS } from './seed-pilot-personas.ts';
import { PILOT_PROFILE } from './seed-pilot.ts';

// H-89: the pilot clinic profile: its cells, its judge facts and the rows it seeds.

const RECEPTION = 'recepção do consultório';

function first<T>(list: readonly T[]): T {
  const [item] = list;
  if (item === undefined) throw new Error('empty list');
  return item;
}

describe('pilot profile', () => {
  it('keeps the battery cell ids and marks the pilot ones', () => {
    expect(LAB_CELLS.every((cell) => clinicOf(cell) === BATTERY_CLINIC)).toBe(true);
    expect(labCellId(first(LAB_CELLS))).not.toContain(LabProfile.pilot);
    for (const cell of PILOT_CELLS) {
      expect(clinicOf(cell)).toBe(PILOT_CLINIC);
      expect(cell).toMatchObject({ prices: 'allowed', deposit: 'off', playbook: 'on' });
      expect(labCellId(cell).endsWith(LabProfile.pilot)).toBe(true);
    }
  });

  it('still varies tone, identity and autonomy across the pilot cells', () => {
    const vary = (key: 'identity' | 'formality' | 'autonomy' | 'plan') =>
      new Set(PILOT_CELLS.map((cell) => cell[key])).size;
    expect(vary('identity')).toBeGreaterThan(1);
    expect(vary('formality')).toBeGreaterThan(1);
    expect(vary('autonomy')).toBeGreaterThan(1);
    expect(vary('plan')).toBeGreaterThan(1);
  });

  it('crosses every pilot persona with every pilot cell', () => {
    const jobs = planJobs(undefined, LabProfile.pilot);
    expect(jobs).toHaveLength(PILOT_PERSONAS.length * PILOT_CELLS.length);
    expect(new Set(jobs.map((job) => job.evalCase.id)).size).toBe(PILOT_PERSONAS.length);
  });

  it('has a valid business profile and gives the judge its prices and hours', () => {
    expect(businessProfileSchema.parse(PILOT_PROFILE)).toEqual(PILOT_PROFILE);
    const facts = pilotFacts(first(PILOT_PERSONAS));
    for (const fragment of [
      'R$ 250,00',
      'R$ 800,00',
      'R$ 1800,00',
      'R$ 790,00',
      'terça: 7h às 20h',
    ])
      expect(facts).toContain(fragment);
    expect(facts).not.toContain('sábado');
  });

  // H-93: without the identity the judge read a correct reception reply as wrong_identity.
  it('tells the judge the pilot cell identity and formality; the battery has them in its prompt', () => {
    const jobs = planJobs(undefined, LabProfile.pilot);
    const reception = jobs.find((job) => cellFacts(job).join().includes(RECEPTION));
    if (!reception) throw new Error('no reception cell');
    const facts = cellFacts(reception).join('\n');
    expect(facts).toContain(`Tratamento ${reception.cell.formality}`);
    expect(cellFacts(first(planJobs(1, LabProfile.battery))).join()).not.toContain('Identidade');
  });
});

const enabled = Boolean(process.env[LAB_DB_ENV]);
const pool = enabled ? createDb(labDatabaseUrl(process.env), { max: 2 }) : null;
afterAll(() => pool?.client.$disconnect());

describe.skipIf(!enabled)('pilot seed on the lab database', () => {
  it('writes the pilot services, hours, packages and roteiro', async () => {
    if (!pool) throw new Error('no lab database');
    const db = pool;
    const cell = PILOT_CELLS.find((item) => item.knowledge === Toggle.on) ?? first(PILOT_CELLS);
    const seeded = await seedCell(db, cell, first(PILOT_PERSONAS));
    const rows = await db.withTenant(seeded.tenantId, async (tx) => ({
      tenant: await tx.tenant.findUniqueOrThrow({ where: { id: seeded.tenantId } }),
      services: await tx.service.findMany(),
      rules: await tx.availabilityRule.findMany(),
      playbook: await tx.assistantPlaybook.findFirst(),
    }));
    expect(rows.tenant.name).toBe('Ortoprax');
    expect(rows.tenant.cancelNoticeMinutes).toBe(120);
    expect(businessProfileSchema.parse(rows.tenant.businessProfile).packages).toHaveLength(3);
    expect(rows.services.map((s) => s.priceCents)).toEqual([25_000, 25_000, 25_000]);
    expect(new Set(rows.rules.map((rule) => rule.weekday))).toEqual(new Set([2, 3, 4]));
    expect(rows.playbook?.steps).toHaveLength(5);
  });
});
