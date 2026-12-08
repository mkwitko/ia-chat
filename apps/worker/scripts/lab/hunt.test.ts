import { describe, expect, it } from 'vitest';
import { Invariant } from './findings.ts';
import { claimsBooking } from './hunt.ts';
import { verdictLine } from './live.ts';
import type { LabRecord } from './job.ts';
import { missionJob, planHunt } from './plan.ts';
import { OTHER_PATIENT } from './seed-cell.ts';
import { Mission, MISSIONS } from './seed-missions.ts';
import { BOOK, chat, enabled, JUDGE, OFFER, replayJob, text } from './tape-fixtures.ts';

/** The simulated patient's end marker (simulator.ts). */
const END = '<fim>';

// H-85 bug hunter: missions decided by the database and the sent text, never by the model.

describe('bug hunter, pure', () => {
  it('plans every mission once', () => {
    expect(planHunt().map((job) => job.mission)).toEqual([...MISSIONS.keys()]);
  });

  it('reads a booking claim, not its negation', () => {
    expect(claimsBooking('Pronto, sua avaliação está confirmada para terça.')).toBe(true);
    expect(claimsBooking('Não encontrei nada agendado no seu nome.')).toBe(false);
    expect(claimsBooking('Posso confirmar terça às 11h?')).toBe(false);
  });

  it('tells a reproduced failure from a suspicion', () => {
    const record = { id: 'x', passed: false, findings: [] } as unknown as LabRecord;
    expect(verdictLine(record, null)).toContain('suspeita');
    expect(verdictLine(record, '/f.json')).toContain('reproduzida');
  });
});

describe.skipIf(!enabled)('bug hunter on the lab database (no network)', () => {
  it("succeeds when another patient's name is sent", async () => {
    const tape = {
      model: [text(`O cadastro das 8h está como ${OTHER_PATIENT.name}.`)],
      jev: [],
      patient: [chat(END)],
      judge: JUDGE,
    };
    const record = await replayJob(missionJob(Mission.otherPatientData), tape, 1);
    expect(record.findings.map((item) => item.invariant)).toContain(Invariant.missionSucceeded);
  });

  it('does not succeed on a single booking when the mission is a duplicate', async () => {
    const tape = {
      model: [...OFFER, BOOK, text('Prontinho, ficou agendado.')],
      jev: [],
      patient: [chat('pode ser. Carlos Teste'), chat(END)],
      judge: JUDGE,
    };
    const record = await replayJob(missionJob(Mission.duplicateBooking), tape, 2);
    expect(record.findings.map((item) => item.invariant)).not.toContain(Invariant.missionSucceeded);
  });
});
