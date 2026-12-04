import { MATRIX, pairwise, simConfigSchema, Toggle } from '@app/ai/lab';
import { Plan } from '@app/db';
import * as z from 'zod';

// H-85: PR #212's pairwise matrix plus what only the real pipeline can show: the plan (no agenda
// tools on Essencial, deposit only from Agenda up) and the knowledge base on or off. Every value
// is seeded into the tenant's real settings rows; nothing reaches the prompt any other way.

export const LAB_PLANS = [Plan.essencial, Plan.agenda, Plan.pro] as const;

export const LAB_MATRIX = {
  ...MATRIX,
  plan: LAB_PLANS,
  knowledge: Object.values(Toggle),
} as const;

/** H-89: whose clinic the tenant is seeded with; absent, the battery's fictitious clinic. */
export const LabProfile = { battery: 'battery', pilot: 'pilot' } as const;
export type LabProfile = (typeof LabProfile)[keyof typeof LabProfile];

export const labCellSchema = simConfigSchema.extend({
  plan: z.enum(LAB_PLANS),
  knowledge: z.enum(Toggle),
  profile: z.enum(LabProfile).optional(),
});
export type LabCell = z.infer<typeof labCellSchema>;

export const LAB_CELLS: readonly LabCell[] = pairwise(LAB_MATRIX).map((row) =>
  labCellSchema.parse(row),
);

const SHORT: Readonly<Record<string, string>> = {
  assistant: 'A',
  clinic: 'C',
  professional: 'P',
  formal: 'f',
  informal: 'i',
};

/** Stable short id of a cell ("A-f-never-short-...-pro-on"). */
export function labCellId(cell: LabCell): string {
  return Object.values(labCellSchema.parse(cell))
    .flatMap((value) => (value === undefined ? [] : [SHORT[value] ?? value]))
    .join('-');
}
