import { QUIROPRAXIA } from './quiropraxia.ts';
import type { Niche } from './types.ts';

export type { Niche } from './types.ts';

/** Every niche page; the home links to each one. A new niche is a file in this folder plus its entry here. */
export const NICHES: readonly Niche[] = [QUIROPRAXIA];
