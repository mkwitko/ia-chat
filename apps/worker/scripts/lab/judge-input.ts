import { isOn, JudgeScope, Speaker, type Line } from '@app/ai/lab';
import { ConversationControl, Plan, type Db } from '@app/db';
import { clinicOf } from './clinic.ts';
import type { TimedOutput } from './facts.ts';
import type { LabConversation, LabJob } from './conversation.ts';
import { readSnapshot, type Snapshot, type SnapshotRun } from './snapshot.ts';

// H-85: what the naturalness judge reads: the clinic's facts, what the cell switched off, the
// conversation, then tool lines the patient never sees. H-87: those lines carry every tool
// result of the run and the database at the end (who has the conversation, why), so a handoff
// the database shows is never "invented" (batch 2: 8 of 8 invented_fact were that or the
// Essencial plan's missing agenda). A recorded run read back (rejudge.ts) has no tool results.

/** One tool result, capped so the judge prompt stays short. */
// H-91: 300 cut a 6-option offer after the first one or two, and the judge called the rest
// invented (pilot run: "12h a 17h" from consultar_horarios marked wrong_tool).
const TOOL_OUTPUT_CHARS = 1_500;
const YES = 'sim';
const NO = 'não';
const NONE = 'nenhum';

export type JudgedRun = SnapshotRun & Pick<LabConversation, 'lines'>;

interface JudgeSource {
  job: LabJob;
  run: JudgedRun;
  tools?: readonly TimedOutput[];
}

export async function judgeInput(db: Db, { job, run, tools = [] }: JudgeSource) {
  const snapshot = await readSnapshot(db, run);
  const facts = [clinicOf(job.cell).facts(job.evalCase), ...cellFacts(job)].join('\n\n');
  const lines = [...interleave(run.lines, tools), databaseLine(snapshot)];
  return { facts, lines, scope: JudgeScope.conversation };
}

/**
 * H-91: each tool line right before the reply it ran for. All at the end, the judge read
 * "remarquei" before the reschedule result and called it wrong_tool (lab daily run 1).
 */
export function interleave(lines: readonly Line[], tools: readonly TimedOutput[]): Line[] {
  let replies = 0;
  const out = lines.flatMap((line) => {
    if (line.speaker !== Speaker.clinic) return [line];
    const before = tools.filter((tool) => tool.reply === replies).map(toolLine);
    replies += 1;
    return [...before, line];
  });
  return [...out, ...tools.filter((tool) => tool.reply >= replies).map(toolLine)];
}

function toolLine({ tool, output }: TimedOutput): Line {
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
