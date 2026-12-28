import { PROFESSIONAL_ID } from '../../../packages/core/src/config-text/fixture.ts';
import type { FreeTimes } from '../src/config-text/visits.ts';

// The free times of the settings-chat lab.

export const TIMES = ['09:00', '10:00', '14:00', '16:00'] as const;
/** Every day has the same four times free. */
export const freeInLab: FreeTimes = ({ day }) =>
  Promise.resolve(
    TIMES.map((time) => ({
      time,
      startsAt: `${day}T${time}:00-03:00`,
      professionalId: PROFESSIONAL_ID,
    })),
  );
