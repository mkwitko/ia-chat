import {
  cancelAppointment,
  confirmAppointment,
  listUpcoming,
  readOnly,
  type UpcomingView,
} from '@app/db';
import { toLocalIso } from '@app/core';
import { tool } from 'ai';
import * as z from 'zod';
import {
  AgendaToolName,
  appointmentOutput,
  calendarOf,
  failure,
  HANDOFF_AFTER_CANCEL_ASK,
  HANDOFF_ABSENCE,
  HANDOFF_BEFORE_MOVE,
  HANDOFF_ON_ARRIVAL,
  type HandoffGuard,
  isDone,
  ToolError,
} from '@app/agent';
import { isAbsenceReason } from './absence-tool.ts';
import { saysArrived } from './arrival.ts';
import { adoptMentions } from './calendar-adopt.ts';
import { calendarMentions, mentionLabels } from './calendar-match.ts';
import { proposeOn } from './propose.ts';
import { saidByProfessional } from './said-by-professional.ts';
import type { ToolContext } from './tools.ts';
import { turnOf } from './turn-guard.ts';
import { joined, plain, recentSaid, turnMessages } from './turn-text.ts';
import { settle } from './verify.ts';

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
/** H-292: a move handed off over the deadline; with another reason (no time suits) it may go. */
const MOVE_WORD = /remarc|reagend|troca|mudar|mudanca/;
const DEADLINE_WORD = /prazo|anteceden|\bhoras\b|politica/;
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

const NO_BOOKING_NOTE =
  'Nenhum agendamento no sistema. Pode ter sido combinado direto com o profissional antes do assistente: não diga que não existe, que não está marcado nem que não há atendimento nesse dia; se a pessoa quer marcar, trocar ou remarcar, siga o fluxo normal: ofereça os horários livres no dia ou período que ela pediu (consultar_horarios) e agende o que ela escolher; se só pergunta se está marcado ou quer confirmar e na_agenda_do_profissional trouxer dia e hora, diga que está na agenda nesse dia e hora (sem chamar confirmar_presenca nem cancelar); senão, se dito_pelo_profissional (ou uma mensagem "[o profissional respondeu]" do histórico) trouxer o horário combinado, responda com ele, sem transferir; sem isso, diga que vai confirmar com o profissional e chame transferir_para_humano; se ela avisa que não vem ou quer cancelar, chame avisar_ausencia e ofereça outros horários, sem transferir.';

/** H-125: a read tool; every query it runs is read-only. */
export function listTool(context: ToolContext) {
  const { db: writer, tenantId, contactId, now, timezone } = context;
  const db = readOnly(writer);
  return tool({
    description:
      'Lista os agendamentos do paciente desta conversa: os futuros e o que está em andamento agora.',
    inputSchema: z.object({}),
    execute: async () => {
      const listed = async () =>
        (await listUpcoming(db, { tenantId, contactId, now })).map((one) => ({
          ...appointmentOutput(one, timezone),
          ...deadlineOutput(one, { now, timezone }),
          ...(one.startsAt <= now ? { ja_comecou: true } : {}),
        }));
      const agendamentos = await listed();
      // H-216: an empty list is not "there is no booking": it may predate the assistant.
      if (agendamentos.length > 0) return { agendamentos };
      const mentions = await calendarMentions(context);
      // H-230: her future events in Google become her appointments.
      if (await adoptMentions(context, mentions)) return { agendamentos: await listed() };
      const naAgenda = mentionLabels(mentions, timezone);
      const dito = await saidByProfessional({ ...context, db });
      return {
        agendamentos,
        ...(naAgenda.length > 0 ? { na_agenda_do_profissional: naAgenda } : {}),
        ...(dito.length > 0 ? { dito_pelo_profissional: dito } : {}),
        observacao: NO_BOOKING_NOTE,
      };
    },
  });
}

/** H-177: the deadline is computed here; the model never works it out from dates. */
function deadlineOutput(
  { cancelUntil, moveUntil, sameDayOnly }: UpcomingView,
  { now, timezone }: { now: Date; timezone: string },
) {
  return {
    dentro_do_prazo_de_cancelamento: now <= cancelUntil,
    prazo_de_cancelamento_ate: toLocalIso(cancelUntil, timezone),
    dentro_do_prazo_para_remarcar: now <= moveUntil,
    prazo_para_remarcar_ate: toLocalIso(moveUntil, timezone),
    // H-301: past the notice, the clinic still takes another time on that day.
    ...(sameDayOnly ? { remarcar_so_no_mesmo_dia: true } : {}),
  };
}

/**
 * H-177: a handoff whose reason is a cancellation while every upcoming appointment is still
 * inside the deadline is refused (H-164 only covered a `cancelar` that had been refused).
 */
export function cancelHandoffGuard(context: ToolContext): HandoffGuard {
  const { db, tenantId, contactId, now } = context;
  return async (motivo) => {
    if (saysArrived(joined(turnMessages(await recentSaid(context))))) return HANDOFF_ON_ARRIVAL;
    const kind = handoffKind(plain(motivo));
    if (!kind) return undefined;
    const upcoming = await listUpcoming(readOnly(db), { tenantId, contactId, now });
    return REFUSALS[kind](upcoming, now);
  };
}

const HandoffKind = { late: 'late', cancel: 'cancel', absent: 'absent' } as const;
type HandoffKind = (typeof HandoffKind)[keyof typeof HandoffKind];

function handoffKind(reason: string): HandoffKind | undefined {
  if (MOVE_WORD.test(reason) && DEADLINE_WORD.test(reason)) return HandoffKind.late;
  if (CANCEL_WORD.test(reason)) return HandoffKind.cancel;
  return isAbsenceReason(reason) ? HandoffKind.absent : undefined;
}

type Refusal = (upcoming: readonly UpcomingView[], now: Date) => object | undefined;
/** H-301: with nothing booked here, a cancellation or an absence never stops the assistant. */
const REFUSALS: Readonly<Record<HandoffKind, Refusal>> = {
  [HandoffKind.late]: (upcoming, now) =>
    upcoming.length > 0 && upcoming.every((one) => now <= one.moveUntil && !one.sameDayOnly)
      ? HANDOFF_BEFORE_MOVE
      : undefined,
  [HandoffKind.cancel]: (upcoming, now) => {
    if (upcoming.length === 0) return HANDOFF_ABSENCE;
    return upcoming.every((one) => now <= one.cancelUntil) ? HANDOFF_AFTER_CANCEL_ASK : undefined;
  },
  [HandoffKind.absent]: (upcoming) => (upcoming.length === 0 ? HANDOFF_ABSENCE : undefined),
};
