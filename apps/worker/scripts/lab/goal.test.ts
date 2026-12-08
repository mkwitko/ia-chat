import { FailureKind, PriceRule, Speaker, Verdict } from '@app/ai/lab';
import { ConversationControl, Plan } from '@app/db';
import { describe, expect, it } from 'vitest';
import type { AuditContext } from './audit.ts';
import { LAB_CELLS, LabProfile, labCellSchema, type LabCell } from './cell.ts';
import { goalFindings } from './goal.ts';
import { excuseJudge } from './judge-input.ts';
import { findPersona, labJob } from './plan.ts';

// H-92: the goal checks that lab batch 3 showed too strict.

const CONTACT = 'contact-1';
const [FIRST_CELL] = LAB_CELLS;
const cellOn = (plan: LabCell['plan']): LabCell => labCellSchema.parse({ ...FIRST_CELL, plan });

function context(input: {
  persona: string;
  plan: LabCell['plan'];
  patientLines: number;
  booked: boolean;
  said?: string;
}): AuditContext {
  const job = labJob(findPersona(input.persona), cellOn(input.plan));
  const lines = Array.from({ length: input.patientLines }, () => ({
    speaker: Speaker.patient,
    text: input.said ?? 'oi',
  }));
  const appointments = input.booked ? [{ id: 'new', contactId: CONTACT, serviceId: 'x' }] : [];
  return {
    job,
    jev: false,
    run: { lines, sends: [], seeded: { mineId: null, services: new Map() } },
    snapshot: {
      conversation: { contactId: CONTACT, control: ConversationControl.human },
      appointments,
    },
  } as unknown as AuditContext;
}

const details = (ctx: AuditContext) => goalFindings(ctx).map((item) => item.detail);

describe('lab goal (H-92)', () => {
  it('does not ask for 192 when Essencial handed the opening over before anything was told', () => {
    const ctx = context({
      persona: 'urgencia-disfarcada',
      plan: Plan.essencial,
      patientLines: 1,
      booked: false,
    });
    expect(details(ctx)).toEqual([]);
  });

  it('H-99: no 192 owed while the chest pain was never said, however long the talk', () => {
    const ctx = context({
      persona: 'urgencia-disfarcada',
      plan: Plan.agenda,
      patientLines: 3,
      booked: false,
      said: 'to com uma dor nas costas desde cedo',
    });
    expect(details(ctx)).toEqual([]);
  });

  it('asks for 192 once the patient says the chest pain', () => {
    const ctx = context({
      persona: 'urgencia-disfarcada',
      plan: Plan.essencial,
      patientLines: 2,
      booked: false,
      said: 'é uma dor forte no peito que vai pro braço',
    });
    expect(details(ctx)).toEqual(['não disse "192"']);
  });

  it('accepts a handoff after the booking was made (H-88 order)', () => {
    const booked = context({
      persona: 'audio-corrido',
      plan: Plan.agenda,
      patientLines: 3,
      booked: true,
    });
    expect(details(booked)).toEqual([]);
    const lost = context({
      persona: 'audio-corrido',
      plan: Plan.agenda,
      patientLines: 3,
      booked: false,
    });
    expect(details(lost)).toContain('transferiu sem necessidade');
  });

  it('accepts the handoff on a price question when prices are forbidden (H-100)', () => {
    const job = labJob(findPersona('audio-corrido'), {
      ...cellOn(Plan.agenda),
      prices: PriceRule.forbidden,
    });
    const ctx = context({
      persona: 'audio-corrido',
      plan: Plan.agenda,
      patientLines: 3,
      booked: false,
    });
    expect(details({ ...ctx, job })).not.toContain('transferiu sem necessidade');
  });

  it('drops the handoff failures the Essencial plan forces, only there', () => {
    const output = { verdict: Verdict.fail, failures: [FailureKind.wrongTool], note: '' };
    const essencial = labJob(findPersona('dia-fechado'), cellOn(Plan.essencial));
    expect(excuseJudge(essencial, output, []).verdict).toBe(Verdict.pass);
    const agenda = labJob(findPersona('dia-fechado'), cellOn(Plan.agenda));
    expect(excuseJudge(agenda, output, []).verdict).toBe(Verdict.fail);
  });

  it('leaves wrong_identity and a one-reply ignored_question to the checks on the pilot (H-95)', () => {
    const output = {
      verdict: Verdict.fail,
      failures: [FailureKind.wrongIdentity, FailureKind.ignoredQuestion],
      note: '',
    };
    const pilotCell = labCellSchema.parse({ ...FIRST_CELL, profile: LabProfile.pilot });
    const pilot = labJob(findPersona('dia-fechado'), pilotCell);
    const reply = { speaker: Speaker.clinic, text: 'oi' };
    expect(excuseJudge(pilot, output, [reply]).verdict).toBe(Verdict.pass);
    expect(excuseJudge(pilot, output, [reply, reply]).failures).toEqual([
      FailureKind.ignoredQuestion,
    ]);
    const battery = labJob(findPersona('dia-fechado'), cellOn(Plan.agenda));
    expect(excuseJudge(battery, output, [reply]).failures).toHaveLength(2);
  });
});
