import { ALL_PERSONAS, crossSample, PriceRule, type EvalCase } from '@app/ai/lab';
import { LAB_CELLS, labCellId, type LabCell } from './cell.ts';
import type { LabJob } from './conversation.ts';

// H-85: which persona meets which cell. `sample` spreads the pairs evenly and deterministically
// (the same crossSample as eval:simulate), so a smaller run still touches every cell.

/** The persona on the cell's settings; the persona's own price rule wins. */
export function labCase(persona: EvalCase, cell: LabCell): EvalCase {
  return {
    ...persona,
    config: cell,
    pricesForbidden: persona.pricesForbidden ?? cell.prices === PriceRule.forbidden,
  };
}

export const jobIdOf = (persona: EvalCase, cell: LabCell): string =>
  `${persona.id}|${labCellId(cell)}`;

export function labJob(persona: EvalCase, cell: LabCell): LabJob {
  return { id: jobIdOf(persona, cell), cell, evalCase: labCase(persona, cell) };
}

export function planJobs(sample?: number): LabJob[] {
  const total = ALL_PERSONAS.length * LAB_CELLS.length;
  return crossSample(ALL_PERSONAS.length, LAB_CELLS.length, sample ?? total).flatMap(
    ([row, column]) => {
      const persona = ALL_PERSONAS[row];
      const cell = LAB_CELLS[column];
      return persona && cell ? [labJob(persona, cell)] : [];
    },
  );
}

export function findPersona(id: string): EvalCase {
  const persona = ALL_PERSONAS.find((item) => item.id === id);
  if (!persona) throw new Error(`lab: unknown persona ${id}`);
  return persona;
}
