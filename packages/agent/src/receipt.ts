import { AgendaError, type AgendaResult, type AppointmentView } from '@app/db';
import { appointmentOutput, failure, handedOver, needsProfessional } from './agenda-support.ts';
import type { ToolEffects } from './shared-tools.ts';

// JOR-01 (H-124): an effect on the agenda ends in a typed receipt, built from the write's result
// and the row read back in a new transaction after the commit. The receipt is internal: what the
// model reads is `toToolOutput`, the same output the tools gave before receipts existed.

export const ReceiptKind = {
  created: 'created',
  /** The same idempotency key ran before (job retry, model fallback): nothing new was written. */
  alreadyExists: 'already_exists',
  slotUnavailable: 'slot_unavailable',
  rejected: 'rejected',
  turnChanged: 'turn_changed',
} as const;

/** The write said yes but the row read back does not show it: nothing is said as done. */
export const NOT_PERSISTED = 'acao_nao_gravada';

export type RejectReason = AgendaError | typeof NOT_PERSISTED;

export type ActionReceipt =
  | {
      kind: typeof ReceiptKind.created | typeof ReceiptKind.alreadyExists;
      appointment: AppointmentView;
    }
  | { kind: typeof ReceiptKind.slotUnavailable; code: AgendaError }
  | { kind: typeof ReceiptKind.rejected; reason: RejectReason }
  | { kind: typeof ReceiptKind.turnChanged };

const TURN_CHANGED_INSTRUCTION =
  'A conversa mudou enquanto você respondia (chegou mensagem nova ou o profissional assumiu). Nada foi feito. Não repita a ação; responda à nova mensagem.';

/** The kind refusal every effect tool returns when the turn went stale. */
export const TURN_CHANGED = {
  ...failure(AgendaError.turnChanged),
  instrucao: TURN_CHANGED_INSTRUCTION,
};

/** H-122 (review item 4): confirmar_presenca on a booking whose Pix is still waiting. */
export const DEPOSIT_NOT_CONFIRMED = {
  erro: AgendaError.depositPending,
  instrucao:
    'Nada foi confirmado: o horário continua reservado esperando o sinal. Diga que a presença fica confirmada depois que o profissional conferir o Pix; não diga que está confirmado nem que o pagamento foi recebido.',
} as const;

const SLOT_ERRORS: ReadonlySet<AgendaError> = new Set([
  AgendaError.slotTaken,
  AgendaError.slotUnavailable,
]);

export interface ReadBack {
  /** The row read after the commit, in a new transaction; null when it is not there. */
  reread: AppointmentView | null;
  /** The idempotency key had already been used before this call. */
  replay: boolean;
}

export function receiptOf(
  result: AgendaResult<AppointmentView>,
  { reread, replay }: ReadBack,
): ActionReceipt {
  if (!result.ok) return refusal(result.error);
  if (!matches(result.value, reread)) return { kind: ReceiptKind.rejected, reason: NOT_PERSISTED };
  const kind = replay ? ReceiptKind.alreadyExists : ReceiptKind.created;
  return { kind, appointment: result.value };
}

function refusal(error: AgendaError): ActionReceipt {
  if (error === AgendaError.turnChanged) return { kind: ReceiptKind.turnChanged };
  if (SLOT_ERRORS.has(error)) return { kind: ReceiptKind.slotUnavailable, code: error };
  return { kind: ReceiptKind.rejected, reason: error };
}

/** Status, time and professional of the committed row are what the write returned. */
function matches(written: AppointmentView, reread: AppointmentView | null): boolean {
  if (reread?.id !== written.id) return false;
  const sameProfessional =
    written.professionalName === undefined || written.professionalName === reread.professionalName;
  return (
    reread.status === written.status &&
    reread.startsAt.getTime() === written.startsAt.getTime() &&
    sameProfessional
  );
}

/** True when the effect is in the database: the output may say it was done. */
export const isDone = (
  receipt: ActionReceipt,
): receipt is Extract<ActionReceipt, { appointment: AppointmentView }> =>
  receipt.kind === ReceiptKind.created || receipt.kind === ReceiptKind.alreadyExists;

/** JOR-02 (H-126): a booking the agenda refused still started one; a stale turn did nothing. */
export const startedBooking = (receipt: ActionReceipt): boolean =>
  receipt.kind === ReceiptKind.slotUnavailable || receipt.kind === ReceiptKind.rejected;

/**
 * What the model reads. A late cancellation or move, a calendar that failed, or a write the row
 * does not show go to the professional (RF-44, A-13, H-124).
 */
export function toToolOutput(
  receipt: ActionReceipt,
  { timezone, effects }: { timezone: string; effects: ToolEffects },
) {
  switch (receipt.kind) {
    case ReceiptKind.created:
    case ReceiptKind.alreadyExists:
      return { agendamento: appointmentOutput(receipt.appointment, timezone) };
    case ReceiptKind.turnChanged:
      return TURN_CHANGED;
    case ReceiptKind.slotUnavailable:
      return failure(receipt.code);
    case ReceiptKind.rejected:
      return rejectedOutput(receipt.reason, effects);
    default: {
      const unreachable: never = receipt;
      return unreachable;
    }
  }
}

function rejectedOutput(reason: RejectReason, effects: ToolEffects) {
  if (reason === AgendaError.depositPending) return DEPOSIT_NOT_CONFIRMED;
  if (reason === NOT_PERSISTED || needsProfessional(reason)) {
    effects.handoff = true;
    return handedOver(reason);
  }
  if (reason === AgendaError.tooLateToCancel) effects.handoff = true;
  return failure(reason);
}
