import {
  AgendaToolName,
  isDone,
  NOT_PERSISTED,
  ReceiptKind,
  receiptOf,
  startedBooking,
  toToolOutput,
  type ActionReceipt,
} from '@app/agent';
import {
  emitJourneyEvent,
  JourneyEventKind,
  JourneySource,
  readOnly,
  recordOpsEvent,
  type AgendaResult,
  type AppointmentView,
  type Db,
} from '@app/db';
import { doneText } from './done-text.ts';
import type { ToolContext } from './tools.ts';
import { writeInTurn } from './turn-guard.ts';

// JOR-01 (H-124): after an effect commits, the row is read back in a new (read-only) transaction
// and the receipt is checked against it. A write the row does not show is never said as done: it
// becomes `rejected{not_persisted}`, an operator event, and the agenda-failure path (handoff).

/** Operator event (ids and the tool name only, never content). */
export const ACTION_NOT_PERSISTED = 'action_not_persisted';

type Scope = Pick<
  ToolContext,
  | 'db'
  | 'tenantId'
  | 'conversationId'
  | 'contactId'
  | 'turnId'
  | 'turnVersion'
  | 'now'
  | 'timezone'
  | 'effects'
>;

export interface Check {
  /** Tool name, kept as the event code. */
  tool: string;
  /** The idempotency key had been used before this call (see `keyUsed`). */
  replay?: boolean;
}

async function rereadAppointment(db: Db, tenantId: string, id: string) {
  const row = await readOnly(db).withTenant(tenantId, (tx) =>
    tx.appointment.findUnique({ where: { id }, include: { professional: true } }),
  );
  if (!row) return null;
  return {
    id: row.id,
    startsAt: row.startsAt,
    status: row.status,
    professionalName: row.professional.name,
  } satisfies Partial<AppointmentView>;
}

/** The receipt of an agenda write and what the model reads of it (unchanged by the receipt). */
export async function settle(
  scope: Scope,
  result: AgendaResult<AppointmentView>,
  check: Check,
): Promise<{ receipt: ActionReceipt; output: object }> {
  const row = result.ok ? await rereadAppointment(scope.db, scope.tenantId, result.value.id) : null;
  const reread = row && result.ok ? { ...result.value, ...row } : null;
  const receipt = receiptOf(result, { reread, replay: check.replay ?? false });
  if (receipt.kind === ReceiptKind.rejected && receipt.reason === NOT_PERSISTED)
    await reportNotPersisted(scope, check.tool);
  if (check.tool === AgendaToolName.book && startedBooking(receipt)) await bookingStarted(scope);
  if (isDone(receipt))
    scope.effects.done = doneText(check.tool, receipt.appointment, scope.timezone);
  return { receipt, output: toToolOutput(receipt, scope) };
}

/** JOR-02 (H-126): a refused or proposed booking moves the journey, under the turn guard. */
export function bookingStarted(scope: Omit<Scope, 'turnId' | 'timezone' | 'effects'>) {
  const { tenantId, contactId, conversationId, now } = scope;
  const event = { kind: JourneyEventKind.booking_started, source: JourneySource.assistant };
  return writeInTurn(scope, (tx) =>
    emitJourneyEvent(tx, { tenantId, contactId, conversationId, ...event, now }),
  );
}

/** A write the row read back does not show: the operator event and the handoff output. */
export async function notPersisted(scope: Scope, tool: string) {
  await reportNotPersisted(scope, tool);
  return toToolOutput({ kind: ReceiptKind.rejected, reason: NOT_PERSISTED }, scope);
}

function reportNotPersisted(scope: Scope, tool: string) {
  return recordOpsEvent(scope.db, {
    event: ACTION_NOT_PERSISTED,
    tenantId: scope.tenantId,
    conversationId: scope.conversationId,
    turnId: scope.turnId,
    code: tool,
  });
}

/** Whether an appointment already carries this idempotency key (a replay, not a new write). */
export async function keyUsed(scope: Pick<Scope, 'db' | 'tenantId'>, key: string) {
  const found = await readOnly(scope.db).withTenant(scope.tenantId, (tx) =>
    tx.appointment.count({ where: { idempotencyKey: key } }),
  );
  return found > 0;
}

/** H-124 for the waitlist: the entry is there when read back after the commit. */
export async function entryPersisted(scope: Pick<Scope, 'db' | 'tenantId'>, id: string) {
  const found = await readOnly(scope.db).withTenant(scope.tenantId, (tx) =>
    tx.slotWaitlistEntry.count({ where: { id } }),
  );
  return found > 0;
}
