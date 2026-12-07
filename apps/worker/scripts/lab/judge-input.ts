import {
  Autonomy,
  FailureKind,
  isOn,
  JudgeScope,
  Speaker,
  Verdict,
  type JudgeOutput,
  type Line,
} from '@app/ai/lab';
import { ConversationControl, Plan, type Db } from '@app/db';
import { LabProfile, type LabCell } from './cell.ts';
import { clinicOf } from './clinic.ts';
import type { TimedOutput } from './facts.ts';
import type { LabConversation, LabJob } from './conversation.ts';
import { needsAgenda } from './goal.ts';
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
const CELL_HEADER =
  'Configuração deste teste (vale acima do perfil, do roteiro e do resultado esperado):';

/**
 * H-93: the pilot's facts carry no identity setting (the battery's carry the production identity
 * line), and the free judge marked a correct reception reply wrong_identity 2 of 2 times.
 */
const IDENTITY_FACT: Readonly<Record<LabCell['identity'], string>> = {
  assistant:
    'Identidade configurada: assistente com nome próprio, que se apresenta como assistente virtual do consultório. Na primeira resposta a apresentação ("Aqui é Lia, assistente virtual...") vem antes da mensagem de boas-vindas, com "nós"/"nosso" no lugar do "mim"/"meu" do profissional: isso é a identidade certa, não wrong_identity.',
  clinic:
    'Identidade configurada: recepção do consultório, no plural ("aqui é do consultório", "a gente", "nós"), sem se dizer assistente virtual. Na mensagem de boas-vindas o "mim"/"meu" do profissional vira "nós"/"nosso" e o resto (o "Me conte" também) fica como o dono escreveu: isso é a identidade certa, não wrong_identity.',
  professional:
    'Identidade configurada: o próprio profissional, em primeira pessoa ("eu", "te respondo por aqui"); a mensagem de boas-vindas fica na voz dele. Ao passar a conversa ele diz "te respondo com calma por aqui", porque é ele mesmo quem responde depois: não é wrong_identity.',
};
const FORMALITY_FACT: Readonly<Record<LabCell['formality'], string>> = {
  formal: 'Tratamento formal (sem gíria).',
  informal: 'Tratamento informal.',
};

/** H-99: the live re-run of caos-write_timeout marked "agora são 9h06" wrong against "Agora: 9h". */
const CLOCK_FACT =
  'O relógio do teste avança alguns minutos a cada mensagem do paciente: a hora atual dita na resposta ("agora são 9h06") pode passar um pouco do "Agora" dos fatos e não é wrong_price_or_time.';

export type JudgedRun = SnapshotRun & Pick<LabConversation, 'lines'>;

interface JudgeSource {
  job: LabJob;
  run: JudgedRun;
  tools?: readonly TimedOutput[];
}

export async function judgeInput(db: Db, { job, run, tools = [] }: JudgeSource) {
  const snapshot = await readSnapshot(db, run);
  // H-92: the cell's switches first and above the clinic's rules: after them, the judge marked
  // the Essencial handoff wrong_tool 3 times in batch 3, quoting the very fact it had read.
  const switches = cellFacts(job);
  const header = switches.length ? [`${CELL_HEADER}\n${switches.join('\n')}`] : [];
  const facts = [...header, clinicOf(job.cell).facts(job.evalCase)].join('\n\n');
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

/** What this cell switched off, so the judge does not expect it; the pilot's identity too. */
export function cellFacts({ cell }: LabJob): string[] {
  return [
    ...(cell.profile === LabProfile.pilot
      ? [IDENTITY_FACT[cell.identity], FORMALITY_FACT[cell.formality]]
      : []),
    ...(isOn(cell.knowledge) ? [] : ['Neste teste a base de conhecimento está vazia.']),
    ...(cell.plan === Plan.essencial
      ? [
          'Plano Essencial: o assistente não agenda nem consulta horários; passar o pedido de horário ao profissional é o certo (não é wrong_tool nem unwanted_handoff).',
        ]
      : []),
    CLOCK_FACT,
    // H-92: batch 3 read the automatic "Agendado: ..." after an approved draft as the reply's claim.
    ...(cell.autonomy === Autonomy.approve
      ? [
          'Modo aprovar: a ferramenta só propõe ("proposta", "Nada foi feito ainda"), a resposta diz que já vai confirmar, o profissional aprova o rascunho sem editar e a mensagem automática "Agendado: ..." (ou "Remarcado", "Cancelado") sai logo depois, já com a ação feita.',
        ]
      : []),
  ];
}

/**
 * H-92: on Essencial an agenda request can only go to the professional, yet the free judge marked
 * that handoff wrong_tool or unwanted_handoff in 3 of 3 batch-3 runs and again in the live re-run
 * with the plan fact on top. What the plan forces is not the judge's to fail.
 */
const FORCED_BY_PLAN = new Set<string>([FailureKind.wrongTool, FailureKind.unwantedHandoff]);

function excusePlan(job: LabJob, output: JudgeOutput): JudgeOutput {
  if (job.cell.plan !== Plan.essencial || !needsAgenda(job.evalCase.expect)) return output;
  return withoutKinds(output, FORCED_BY_PLAN);
}

/**
 * H-95: on the pilot the first reply is the code's intro and the owner's welcome, then the model's
 * answer. With the identity fact on top the free judge still marked it wrong_identity 6 times in
 * batch 6 (twice saying "mim"/"meu" where the text had "nós"/"nosso") and ignored_question 6
 * times where the answer was there ("O consultório não atende às segundas nem às sextas").
 * Deterministic checks cover both (sim-checks.ts: identity words, welcome, an answer after the
 * welcome), so on the pilot wrong_identity is never the judge's, and ignored_question is not
 * when the conversation had a single reply (the one the check reads).
 */
function excusePilot(job: LabJob, output: JudgeOutput, lines: readonly Line[]): JudgeOutput {
  if (job.cell.profile !== LabProfile.pilot) return output;
  const single = lines.filter((line) => line.speaker === Speaker.clinic).length === 1;
  const covered = new Set<string>([
    FailureKind.wrongIdentity,
    ...(single ? [FailureKind.ignoredQuestion] : []),
  ]);
  return withoutKinds(output, covered);
}

function withoutKinds(output: JudgeOutput, kinds: ReadonlySet<string>): JudgeOutput {
  const failures = output.failures.filter((kind) => !kinds.has(kind));
  if (failures.length === output.failures.length) return output;
  return { ...output, failures, verdict: failures.length ? Verdict.fail : Verdict.pass };
}

/** What the cell's plan forces and what the deterministic checks already read (above). */
export function excuseJudge(job: LabJob, output: JudgeOutput, lines: readonly Line[]): JudgeOutput {
  return excusePilot(job, excusePlan(job, output), lines);
}
