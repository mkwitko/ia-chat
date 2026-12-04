import type { Chat } from '@app/ai/lab';
import type { Db } from '@app/db';
import { describe, expect, it } from 'vitest';
import { metamorphicMismatches } from './behavior-audit.ts';
import { behaviorPatient, fitsGoal, Period, pickSlot, wordingPrompt } from './behavior.ts';
import { planBehavior } from './plan.ts';
import { BEHAVIOR_SCRIPTS, findScript } from './seed-behavior.ts';

// Behavioral collection, pure parts: the goal stays private, the patient follows its script.

const TUESDAY = 2;
const TUESDAY_9 = new Date('2027-01-05T09:00:00-03:00');
const TUESDAY_15 = new Date('2027-01-05T15:30:00-03:00');
const WEDNESDAY_15 = new Date('2027-01-06T15:00:00-03:00');
const NO_DB = {} as Db;
const echo: Chat = (request) =>
  Promise.resolve({ text: request.prompt, usage: { input: 1, output: 1 } });

describe('private goal', () => {
  it('never reaches the wording prompt: changing the goal changes nothing the model reads', () => {
    for (const script of BEHAVIOR_SCRIPTS) {
      const other = { ...script, goal: { service: 'pacote', weekday: 6, period: Period.morning } };
      for (const step of script.steps)
        expect(wordingPrompt(other, step)).toEqual(wordingPrompt(script, step));
    }
  });

  it('picks the earliest offered slot that fits the day and period', () => {
    const goal = { service: 'avaliacao', weekday: TUESDAY, period: Period.afternoon };
    expect(fitsGoal(goal, TUESDAY_9)).toBe(false);
    expect(pickSlot(goal, [WEDNESDAY_15, TUESDAY_15, TUESDAY_9])).toBe('terça 15h30');
    expect(pickSlot({ service: 'avaliacao' }, [WEDNESDAY_15, TUESDAY_9])).toBe('terça 9h');
  });
});

describe('scripted patient', () => {
  it('plays its steps in order, rewords briefs, and is done after the last', async () => {
    const script = findScript('some-e-volta');
    const patient = behaviorPatient(script, { chat: echo, db: NO_DB });
    const first = await patient.turn({} as never, []);
    expect(first).toBe(script.steps[1]?.say);
    expect(patient.gapMinutes(1)).toBeGreaterThan(60);
    const second = await patient.turn({} as never, []);
    expect(second).toContain('o primeiro que tiver');
    expect(await patient.turn({} as never, [])).toBeNull();
  });

  it('plans one job per script on the acting cell', () => {
    expect(planBehavior().map((job) => job.behavior)).toEqual(BEHAVIOR_SCRIPTS.map((s) => s.id));
  });
});

describe('metamorphic pairs', () => {
  it('reports pairs whose equivalent wordings ended differently', () => {
    const records = [
      { pair: 'p', outcome: 'avaliacao|2|morning' },
      { pair: 'p', outcome: 'nenhum' },
      { pair: 'q', outcome: 'x' },
      { pair: 'q', outcome: 'x' },
      { outcome: 'y' },
    ];
    expect(metamorphicMismatches(records)).toEqual(['p: avaliacao|2|morning ≠ nenhum']);
  });
});
