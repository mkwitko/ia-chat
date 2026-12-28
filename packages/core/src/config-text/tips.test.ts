import { describe, expect, it } from 'vitest';
import { Feature } from '../features.ts';
import { EMPTY_ACCOUNT } from './fixture.ts';
import type { ConfigState } from './state.ts';
import { chatTips, MAX_TIPS, tipKeySchema, type TipSignals } from './tips.ts';

const QUIET: TipSignals = {
  trouble: [],
  ratings: [],
  unhappy: 0,
  noShows: 0,
  newFaces: 0,
  dismissed: new Set(),
};
const ID = '11111111-1111-4111-8111-111111111111';
const ASKED: ConfigState = {
  ...EMPTY_ACCOUNT,
  unanswered: [{ id: ID, ids: [ID], question: 'atende criança?', count: 3 }],
};
const keys = (signals: Partial<TipSignals>, state = EMPTY_ACCOUNT) =>
  chatTips({ ...QUIET, ...signals }, state).map(({ key }) => key);
const BUSY: Partial<TipSignals> = {
  trouble: ['time_off'],
  ratings: ['tone_off'],
  unhappy: 1,
  noShows: 4,
  newFaces: 3,
};

describe('what the chat suggests by itself (H-285)', () => {
  it('says nothing when nothing goes wrong', () => {
    expect(keys({})).toEqual([]);
  });

  it('at most three, what just failed and what clients wait for first', () => {
    const shown = keys(BUSY, ASKED);
    expect(shown).toHaveLength(MAX_TIPS);
    expect(shown).toEqual(['trouble:time_off', `unanswered:${ID}`, 'rating:tone_off']);
  });

  it('a dismissed one gives its place to the next', () => {
    const dismissed = new Set(['trouble:time_off', 'rating:tone_off']);
    expect(keys({ ...BUSY, dismissed }, ASKED)).toEqual([
      `unanswered:${ID}`,
      'unhappy',
      'new_faces',
    ]);
  });

  it('few no-shows, or the reminder already on, ask for nothing', () => {
    expect(keys({ noShows: 2 })).toEqual([]);
    expect(keys({ noShows: 3 })).toEqual(['no_shows']);
    const features = EMPTY_ACCOUNT.features.map((one) =>
      one.feature === Feature.noShowRiskReminder ? { ...one, enabled: true } : one,
    );
    expect(keys({ noShows: 9 }, { ...EMPTY_ACCOUNT, features })).toEqual([]);
  });

  it('every key can be dismissed through the route', () => {
    for (const key of [...keys(BUSY, ASKED), 'unhappy', 'new_faces', 'no_shows'])
      expect(tipKeySchema.safeParse(key).success).toBe(true);
  });
});
