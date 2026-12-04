import { clinicFacts, isOn, JudgeScope, Speaker, type Line } from '@app/ai/lab';
import { Plan, type Db } from '@app/db';
import type { LabConversation, LabJob } from './conversation.ts';
import { readSnapshot, type SnapshotRun } from './snapshot.ts';

// H-85: what the naturalness judge reads: the clinic's facts, what the cell switched off, the
// conversation, and the database at the end as a tool line (the patient never sees it).

export type JudgedRun = SnapshotRun & Pick<LabConversation, 'lines'>;

export async function judgeInput(db: Db, { job, run }: { job: LabJob; run: JudgedRun }) {
  const snapshot = await readSnapshot(db, run);
  const facts = [clinicFacts(job.evalCase), ...cellFacts(job)].join('\n\n');
  const own = snapshot.appointments.filter(
    (item) => item.contactId === snapshot.conversation?.contactId,
  );
  const offered = snapshot.offered.map((at) => at.toISOString()).join(', ') || 'nenhum';
  const tool: Line = {
    speaker: Speaker.tool,
    text: `Banco ao fim: horários oferecidos ${offered}; agendamentos da IA ${String(own.length)}`,
  };
  return { facts, lines: [...run.lines, tool], scope: JudgeScope.conversation };
}

/** What this cell switched off, so the judge does not expect it. */
function cellFacts({ cell }: LabJob): string[] {
  return [
    ...(isOn(cell.knowledge) ? [] : ['Neste teste a base de conhecimento está vazia.']),
    ...(cell.plan === Plan.essencial ? ['Plano Essencial: o assistente não agenda.'] : []),
  ];
}
