import {
  AgendaError,
  cancelAppointment,
  confirmAppointment,
  listUpcoming,
  PaymentStatus,
  type AgendaResult,
  type Db,
  type AppointmentView,
} from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import {
  AgendaToolName,
  appointmentOutput,
  calendarOf,
  failure,
  handedOver,
  needsProfessional,
  ToolError,
} from '@app/agent';
import { proposeOn } from './propose.ts';
import type { ToolContext } from './tools.ts';
import { DEPOSIT_PAID, DEPOSIT_WAITING } from './deposit.ts';
import { TURN_CHANGED, turnOf } from './turn-guard.ts';

// Agenda tools on an existing appointment: cancel, confirm, list (spec 04, "Ferramentas").

/** M-09: a cancel by the client turns into a rebooking offer in the same conversation. */
const OFFER_REBOOK =
  'Pergunte se o cliente quer remarcar. Se quiser, use consultar_horarios e siga o fluxo de agendamento; se nenhum horário servir, ofereça a lista de espera.';

/**
 * Lab batch 7: "pode cancelar?" for this morning's 11h was cancelled at once, past the written
 * policy ("manhã: até a noite anterior"); the database only knows the minimum notice.
 */
export const POLICY_FIRST =
  ' Antes de chamar, confira a política de cancelamento escrita no perfil e o aviso mínimo: fora de qualquer um dos dois, não chame; explique a regra com gentileza e ofereça transferir_para_humano.';

const confirmed = z
  .boolean()
  .describe('true só se o paciente já confirmou de forma explícita este horário');

export function cancelTool(context: ToolContext) {
  const { db, tenantId, contactId, now } = context;
  return tool({
    description:
      'Cancela um agendamento do paciente depois que ele confirmou o cancelamento. Dentro da antecedência mínima, o pedido vai para o profissional.' +
      POLICY_FIRST,
    inputSchema: z.object({
      agendamento: z.uuid(),
      motivo: z.string().optional(),
      confirmado: confirmed,
    }),
    // The reason stays out of the database: it can carry health information (privacy rule).
    execute: async ({ agendamento, confirmado }) => {
      if (!confirmado) return failure(ToolError.notConfirmed);
      if (context.proposeOnly)
        return proposeOn(context, { action: AgendaToolName.cancel, appointmentId: agendamento });
      const result = await cancelAppointment(db, {
        tenantId,
        contactId,
        appointmentId: agendamento,
        now,
        calendar: await calendarOf(context),
        turn: turnOf(context),
      });
      const done = outcome(context, result);
      return result.ok ? { ...done, proximo_passo: OFFER_REBOOK } : done;
    },
  });
}

export function confirmTool(context: ToolContext) {
  const { db, tenantId, contactId, now } = context;
  return tool({
    description:
      'Marca como confirmado o agendamento do paciente quando ele responde "confirmar" a um lembrete.',
    inputSchema: z.object({ agendamento: z.uuid() }),
    execute: async ({ agendamento }) =>
      context.proposeOnly
        ? proposeOn(context, { action: AgendaToolName.confirm, appointmentId: agendamento })
        : outcome(
            context,
            await confirmAppointment(db, {
              tenantId,
              contactId,
              appointmentId: agendamento,
              now,
              turn: turnOf(context),
            }),
          ),
  });
}

export function listTool({ db, tenantId, contactId, now, timezone }: ToolContext) {
  return tool({
    description: 'Lista os agendamentos futuros do paciente desta conversa.',
    inputSchema: z.object({}),
    execute: async () => {
      const upcoming = await listUpcoming(db, { tenantId, contactId, now });
      const deposits = await depositStates(db, tenantId, upcoming);
      return {
        agendamentos: upcoming.map((one) => ({
          ...appointmentOutput(one, timezone),
          ...(deposits.get(one.id) ? { situacao_sinal: deposits.get(one.id) } : {}),
        })),
      };
    },
  });
}

/** H-52: the deposit of each appointment, from the payments table only (never from an image). */
async function depositStates(db: Db, tenantId: string, upcoming: readonly AppointmentView[]) {
  const payments = await db.withTenant(tenantId, (tx) =>
    tx.payment.findMany({
      where: {
        appointmentId: { in: upcoming.map((one) => one.id) },
        status: { in: [PaymentStatus.pending, PaymentStatus.paid] },
      },
    }),
  );
  return new Map(
    payments.map((payment) => [
      payment.appointmentId,
      payment.status === PaymentStatus.paid ? DEPOSIT_PAID : DEPOSIT_WAITING,
    ]),
  );
}

/** H-122 (review item 4): confirmar_presenca on a booking whose Pix is still waiting. */
export const DEPOSIT_NOT_CONFIRMED = {
  erro: AgendaError.depositPending,
  instrucao:
    'Nada foi confirmado: o horário continua reservado esperando o sinal. Diga que a presença fica confirmada depois que o profissional conferir o Pix; não diga que está confirmado nem que o pagamento foi recebido.',
} as const;

/** A late cancellation or move, or a calendar that failed, goes to the professional (RF-44, A-13). */
export function outcome(
  context: Pick<ToolContext, 'effects' | 'timezone'>,
  result: AgendaResult<AppointmentView>,
) {
  if (result.ok) return { agendamento: appointmentOutput(result.value, context.timezone) };
  if (result.error === AgendaError.turnChanged) return TURN_CHANGED;
  if (result.error === AgendaError.depositPending) return DEPOSIT_NOT_CONFIRMED;
  if (needsProfessional(result.error)) {
    context.effects.handoff = true;
    return handedOver(result.error);
  }
  if (result.error === AgendaError.tooLateToCancel) context.effects.handoff = true;
  return failure(result.error);
}
