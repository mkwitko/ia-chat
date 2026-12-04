import type { ToolOutput } from '@app/ai';
import { isOn, JudgeScope, Speaker, type Line } from '@app/ai/lab';
import { ConversationControl, Plan, type Db } from '@app/db';
import { clinicOf } from './clinic.ts';
import type { LabConversation, LabJob } from './conversation.ts';
import { readSnapshot, type Snapshot, type SnapshotRun } from './snapshot.ts';

// H-85: what the naturalness judge reads: the clinic's facts, what the cell switched off, the
// conversation, then tool lines the patient never sees. H-87: those lines carry every tool
// result of the run and the database at the end (who has the conversation, why), so a handoff
// the database shows is never "invented" (batch 2: 8 of 8 invented_fact were that or the
// Essencial plan's missing agenda). A recorded run read back (rejudge.ts) has no tool results.

/** One tool result is enough to show what it said; the judge prompt stays short. */
const TOOL_OUTPUT_CHARS = 300;
const YES = 'sim';
const NO = 'não';
const NONE = 'nenhum';

export type JudgedRun = SnapshotRun & Pick<LabConversation, 'lines'>;

interface JudgeSource {
  job: LabJob;
  run: JudgedRun;
  tools?: readonly ToolOutput[];
}

export async function judgeInput(db: Db, { job, run, tools = [] }: JudgeSource) {
  const snapshot = await readSnapshot(db, run);
  const facts = [clinicOf(job.cell).facts(job.evalCase), ...cellFacts(job)].join('\n\n');
  const lines = [...run.lines, ...tools.map(toolLine), databaseLine(snapshot)];
  return { facts, lines, scope: JudgeScope.conversation };
}

function toolLine({ tool, output }: ToolOutput): Line {
  const text = JSON.stringify(output ?? null).slice(0, TOOL_OUTPUT_CHARS);
  return { speaker: Speaker.tool, text: `${tool} → ${text}` };
}

function databaseLine(snapshot: Snapshot): Line {
  const { conversation } = snapshot;
  const own = snapshot.appointments.filter((item) => item.contactId === conversation?.contactId);
  const offered = snapshot.offered.map((at) => at.toISOString()).join(', ') || NONE;
  const human = conversation?.control === ConversationControl.human;
  const handoff = human ? `${YES} (${conversation.controlReason ?? NONE})` : NO;
  const blocked = snapshot.turns.filter((turn) => turn.validationBlocked).length;
  return {
    speaker: Speaker.tool,
    text: `Banco ao fim: horários oferecidos ${offered}; agendamentos da IA ${String(own.length)}; conversa passada ao profissional: ${handoff}; respostas barradas pela validação: ${String(blocked)}`,
  };
}

/** What this cell switched off, so the judge does not expect it. */
function cellFacts({ cell }: LabJob): string[] {
  return [
    ...(isOn(cell.knowledge) ? [] : ['Neste teste a base de conhecimento está vazia.']),
    ...(cell.plan === Plan.essencial
      ? [
          'Plano Essencial: o assistente não agenda nem consulta horários; passa o pedido ao profissional.',
        ]
      : []),
  ];
}
