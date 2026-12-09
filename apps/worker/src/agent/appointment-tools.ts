import {
  cancelAppointment,
  confirmAppointment,
  listUpcoming,
  PaymentStatus,
  readOnly,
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
  isDone,
  ToolError,
} from '@app/agent';
import { proposeOn } from './propose.ts';
import type { ToolContext } from './tools.ts';
import { DEPOSIT_PAID, DEPOSIT_WAITING } from './deposit.ts';
import { turnOf } from './turn-guard.ts';
import { plain, recentSaid, turnMessages } from './turn-text.ts';
import { settle } from './verify.ts';

export { DEPOSIT_NOT_CONFIRMED } from '@app/agent';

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

/**
 * Spec 04 ("cancelar exige que a mensagem anterior do paciente seja uma confirmação"); FID-02
 * live run: "quero cancelar meu ajuste de quinta" was cancelled at once, 3 of 3. The code asks
 * that the last reply spoke of the cancellation, or that the person pressed a cancel button. As
 * in H-141, with no readable text in the turn the guard does not act.
 */
const CANCEL_WORD = /cancel|desmarc/;
export const CONFIRM_CANCEL_FIRST = {
  erro: 'cancelamento_nao_confirmado',
  instrucao:
    'Nada foi cancelado. Diga qual agendamento é (dia e hora) e pergunte se a pessoa confirma o cancelamento; chame cancelar só depois que ela disser que sim.',
} as const;

async function cancelAsked(context: ToolContext): Promise<boolean> {
  const said = await recentSaid(context);
  const turn = turnMessages(said);
  if (!turn.some((one) => one.text.trim())) return true;
  const pressed = turn.some((one) => one.button && CANCEL_WORD.test(plain(one.text)));
  const lastReply = said.findLast((one) => !one.patient);
  return pressed || (lastReply !== undefined && CANCEL_WORD.test(plain(lastReply.text)));
}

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
      if (!(await cancelAsked(context))) {
        context.effects.cancelNeedsConfirmation = true;
        return CONFIRM_CANCEL_FIRST;
      }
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
      const { receipt, output } = await settle(context, result, { tool: AgendaToolName.cancel });
      return isDone(receipt) ? { ...output, proximo_passo: OFFER_REBOOK } : output;
    },
  });
}

export function confirmTool(context: ToolContext) {
  const { db, tenantId, contactId, now } = context;
  return tool({
    description:
      'Marca como confirmado o agendamento do paciente quando ele responde "confirmar" a um lembrete.',
    inputSchema: z.object({ agendamento: z.uuid() }),
    execute: async ({ agendamento }) => {
      if (context.proposeOnly)
        return proposeOn(context, { action: AgendaToolName.confirm, appointmentId: agendamento });
      const result = await confirmAppointment(db, {
        tenantId,
        contactId,
        appointmentId: agendamento,
        now,
        turn: turnOf(context),
      });
      return (await settle(context, result, { tool: AgendaToolName.confirm })).output;
    },
  });
}

/** H-125: a read tool; every query it runs is read-only. */
export function listTool({ db: writer, tenantId, contactId, now, timezone }: ToolContext) {
  const db = readOnly(writer);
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
