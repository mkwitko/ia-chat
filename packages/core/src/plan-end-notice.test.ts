import { describe, expect, it } from 'vitest';
import { planEndEmail, planEndStage, PlanEndNotice } from './plan-end-notice.ts';

const NOW = new Date('2027-06-01T12:00:00Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

describe('planEndStage', () => {
  it('warns a week before and a day before; nothing earlier or without an end', () => {
    expect(planEndStage(at(8), NOW)).toBeNull();
    expect(planEndStage(at(7), NOW)).toBe(PlanEndNotice.week);
    expect(planEndStage(at(1.5), NOW)).toBe(PlanEndNotice.week);
    expect(planEndStage(at(1), NOW)).toBe(PlanEndNotice.day);
    expect(planEndStage(at(0.2), NOW)).toBe(PlanEndNotice.day);
    expect(planEndStage(null, NOW)).toBeNull();
  });

  it('says ended from the end date on', () => {
    expect(planEndStage(at(0), NOW)).toBe(PlanEndNotice.ended);
    expect(planEndStage(at(-1), NOW)).toBe(PlanEndNotice.ended);
  });
});

describe('planEndEmail', () => {
  it('names the date before the end and how to reactivate after it', () => {
    const before = planEndEmail({ to: 'a@b.c', stage: PlanEndNotice.week, endsOn: '01/07/2027' });
    expect(before.text).toContain('01/07/2027');
    expect(before.text).toContain('para de responder');
    const ended = planEndEmail({ to: 'a@b.c', stage: PlanEndNotice.ended, endsOn: '01/07/2027' });
    expect(ended.subject).toBe('Seu plano terminou e o assistente parou de responder');
    expect(ended.text).toContain('responda este e-mail');
  });
});
