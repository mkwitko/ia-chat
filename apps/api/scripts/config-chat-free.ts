import { PROFESSIONAL_ID } from '../../../packages/core/src/config-text/fixture.ts';
import type { FreeTimes } from '../src/config-text/visits.ts';
import type { Results } from '../src/config-text/looks.ts';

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

const COUNT = 3;
/** Every number of the results is the same, so a reply cannot pass by repeating one. */
export const resultsInLab: Results = {
  summary: () =>
    Promise.resolve({
      conversations: COUNT,
      newContacts: COUNT,
      appointments: { booked: COUNT, rescheduled: COUNT, cancelled: COUNT },
      attendance: { attended: COUNT, noShow: COUNT, unmarked: COUNT },
    }),
  answer: (queryId, period) =>
    Promise.resolve({
      period,
      answer: { queryId, total: COUNT, rows: [], people: null, minSample: COUNT },
    }),
};
