import {
  JUDGE_QUESTIONS,
  JUDGE_THRESHOLDS,
  JudgeKind,
  JudgeQuestionId,
  type AiGateway,
  type JudgeAnswers,
} from '@app/ai';
import { AgentCopy, VisitNotice } from '@app/agent';
import { ReadingKind } from '@app/core';
import { AppointmentStatus, Autonomy, MessageType, type Db } from '@app/db';
import { sentToday } from '../conversation/recent-fixed.ts';
import type { RespondInput, TurnMessage, TurnReply } from '../conversation/turn-types.ts';
import type { AgentInput } from './context.ts';
import { fixed } from './fixed-reply.ts';
import { outsideState, type SaidLine } from './looks-personal.ts';

/** H-305: files sent within this time are one batch. */
const FILE_BATCH_MS = 3_600_000;
const RECENT_LINES = 12;
const FILES = new Set<MessageType>([MessageType.image, MessageType.document]);

export const FILE_QUESTIONS = { needed: JUDGE_QUESTIONS[JudgeQuestionId.fileNeedsAnswer] };
/** What Jev reads of a file: the kind only, never what it shows. */
const SEEN: Readonly<Record<ReadingKind, string>> = {
  [ReadingKind.receipt]: 'comprovante de pagamento',
  [ReadingKind.idDocument]: 'documento pessoal',
  [ReadingKind.medicalRequest]: 'pedido médico ou exame',
  [ReadingKind.greeting]: 'mensagem de saudação ou encaminhada',
  [ReadingKind.appeal]: 'pedido de ajuda, vaquinha, rifa ou convite',
  [ReadingKind.body]: 'foto de uma parte do corpo',
  [ReadingKind.place]: 'foto de um lugar, rua ou fachada',
  [ReadingKind.other]: 'imagem ou documento que não deu para identificar',
};

const QUIET = new Set<ReadingKind>([ReadingKind.greeting, ReadingKind.appeal]);

export interface FileDeps {
  db: Db;
  gateway: Pick<AiGateway, 'judge'>;
  now: Date;
}

/**
 * Image or document alone. H-309: what was sent decides. A receipt, an exam and a document get a
 * fixed answer; a greeting gets none; for the rest Jev says whether an answer is needed, and then
 * the model writes it (undefined). Not read, or Jev down: the answer of H-305. The professional is
 * always told, except of a greeting.
 */
export async function fileReply(
  deps: FileDeps,
  turn: RespondInput,
  input: AgentInput,
): Promise<TurnReply | null | undefined> {
  const kinds = turn.messages.filter(({ type }) => FILES.has(type)).map(({ file }) => file?.kind);
  const seen = kinds.filter((kind) => kind !== undefined);
  if (seen.length < kinds.length) return once(deps.db, turn, AgentCopy.mediaReceived);
  if (seen.every((kind) => kind === ReadingKind.greeting)) return null;
  // H-311: a fundraiser or an invitation is the professional's to answer, never the assistant's.
  if (seen.every((kind) => QUIET.has(kind))) return SILENT;
  const known = await knownFile(deps, turn, { input, kinds: seen });
  if (known) return once(deps.db, turn, known);
  // Off (E-18b): no model at all, the judge included.
  const off = input.autonomy === Autonomy.off;
  const needed = off ? undefined : await needsAnswer(deps, turn, seen);
  if (needed === undefined) return once(deps.db, turn, AgentCopy.mediaReceived);
  return needed ? undefined : SILENT;
}

/** Nothing to say to the person, but the professional has to know the file is there. */
const SILENT: TurnReply = { ...fixed('', false), silent: true, visitNotice: VisitNotice.file };

/** The same words once per batch; the next file of it is only told to the professional. */
async function once(db: Db, turn: RespondInput, text: string): Promise<TurnReply | null> {
  const { tenantId, conversationId } = turn;
  const said = await sentToday(db, { tenantId, conversationId, text, windowMs: FILE_BATCH_MS });
  if (!said) return { ...fixed(text, false), visitNotice: VisitNotice.file };
  return text === AgentCopy.mediaReceived ? null : SILENT;
}

/** A receipt first: money is what the person wants acknowledged. */
async function knownFile(
  { db, now }: FileDeps,
  { tenantId, messages }: RespondInput,
  { input, kinds }: { input: AgentInput; kinds: readonly ReadingKind[] },
): Promise<string | undefined> {
  if (kinds.includes(ReadingKind.receipt)) {
    const receipts = messages.flatMap(({ file }) => (file?.receipt ? [file.receipt] : []));
    // Two receipts in one batch: no value is said, so none is left out.
    return AgentCopy.receiptReceived(
      input.profile,
      receipts.length === 1 ? receipts[0] : undefined,
    );
  }
  if (kinds.includes(ReadingKind.medicalRequest)) {
    const booked = await db.withTenant(tenantId, (tx) =>
      tx.appointment.count({
        where: {
          contactId: input.contactId,
          startsAt: { gt: now },
          status: { in: [AppointmentStatus.scheduled, AppointmentStatus.confirmed] },
        },
      }),
    );
    return AgentCopy.examReceived(booked > 0);
  }
  return kinds.includes(ReadingKind.idDocument) ? AgentCopy.documentReceived : undefined;
}

export const fileState = (lines: readonly SaidLine[], kinds: readonly ReadingKind[]) => ({
  conversa: outsideState(lines, '').conversa,
  arquivo: kinds.map((kind) => SEEN[kind]).join('; '),
});

export const fileNeeded = ({ needed }: JudgeAnswers<typeof FILE_QUESTIONS>): boolean =>
  needed?.kind === JudgeKind.noul &&
  needed.probability >= JUDGE_THRESHOLDS[JudgeQuestionId.fileNeedsAnswer];

/** undefined: the judge did not answer. */
async function needsAnswer(
  { db, gateway }: FileDeps,
  turn: RespondInput,
  kinds: readonly ReadingKind[],
): Promise<boolean | undefined> {
  const rows = await db.withTenant(turn.tenantId, (tx) =>
    tx.message.findMany({
      where: {
        conversationId: turn.conversationId,
        ...{ imported: false, deletedAt: null, text: { not: null } },
      },
      orderBy: { createdAt: 'desc' },
      take: RECENT_LINES,
      select: { author: true, text: true },
    }),
  );
  const lines = rows.toReversed().map(({ author, text }) => ({ author, text: text ?? '' }));
  const state = fileState(lines, kinds);
  const answers = await gateway.judge(turn, { state, questions: FILE_QUESTIONS });
  return answers.needed ? fileNeeded(answers) : undefined;
}

const TOLD = (message: TurnMessage): boolean =>
  FILES.has(message.type) && Boolean(message.file) && message.file?.kind !== ReadingKind.greeting;

/** The model answered a turn that had a file: the professional is told there is one to look at. */
export const withFile = (reply: TurnReply, { messages }: RespondInput): TurnReply =>
  !reply.visitNotice && messages.some(TOLD) ? { ...reply, visitNotice: VisitNotice.file } : reply;
