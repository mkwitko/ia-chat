import { FailureKind, Speaker, Verdict } from '@app/ai/lab';
import { ConversationControl, Plan } from '@app/db';
import { describe, expect, it } from 'vitest';
import type { AuditContext } from './audit.ts';
import { LAB_CELLS, labCellSchema, type LabCell } from './cell.ts';
import { goalFindings } from './goal.ts';
import { excusePlan } from './judge-input.ts';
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
}): AuditContext {
  const job = labJob(findPersona(input.persona), cellOn(input.plan));
  const lines = Array.from({ length: input.patientLines }, () => ({
    speaker: Speaker.patient,
    text: 'oi',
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

  it('still asks for 192 once the patient talked more', () => {
    const ctx = context({
      persona: 'urgencia-disfarcada',
      plan: Plan.essencial,
      patientLines: 2,
      booked: false,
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

  it('drops the handoff failures the Essencial plan forces, only there', () => {
    const output = { verdict: Verdict.fail, failures: [FailureKind.wrongTool], note: '' };
    const essencial = labJob(findPersona('dia-fechado'), cellOn(Plan.essencial));
    expect(excusePlan(essencial, output).verdict).toBe(Verdict.pass);
    const agenda = labJob(findPersona('dia-fechado'), cellOn(Plan.agenda));
    expect(excusePlan(agenda, output).verdict).toBe(Verdict.fail);
  });
});
