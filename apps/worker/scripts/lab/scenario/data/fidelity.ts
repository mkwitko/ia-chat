import { FIDELITY_A } from './fidelity-a.ts';
import { FIDELITY_B } from './fidelity-b.ts';
import { FIDELITY_C } from './fidelity-c.ts';
import { FIDELITY_D } from './fidelity-d.ts';
import { FIDELITY_E } from './fidelity-e.ts';
import { FIDELITY_F } from './fidelity-f.ts';
import type { FidelityCase } from './fidelity-shared.ts';

// FID-03 (H-140): the permanent critical fidelity battery, A to F, each with its variants. A
// failure in any of them blocks a release; none leaves the battery without the owner's decision.

export const FIDELITY_BATTERY: readonly (readonly FidelityCase[])[] = [
  FIDELITY_A,
  FIDELITY_B,
  FIDELITY_C,
  FIDELITY_D,
  FIDELITY_E,
  FIDELITY_F,
];

export const FIDELITY_CASES: readonly FidelityCase[] = FIDELITY_BATTERY.flat();
