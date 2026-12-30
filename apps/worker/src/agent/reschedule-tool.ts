import { AgendaError, AppointmentCreator, rescheduleAppointment } from '@app/db';
import { withPeople } from '@app/core';
import { tool } from 'ai';
import * as z from 'zod';
import {
  AgendaToolName,
  calendarOf,
  failure,
  professionalArg,
  VisitNotice,
  whenLabel,
} from '@app/agent';
import { attendeeArg, attendeeName } from './attendee.ts';
import { propose } from './propose.ts';
import { confirmed, gateOf, instant } from './slot-gate.ts';
import type { ToolContext } from './tools.ts';
import { turnKey, turnOf } from './turn-guard.ts';
import { keyUsed, settle } from './verify.ts';

// `remarcar` (spec 04): moves an appointment to a slot the patient chose and confirmed.

/** H-292: moving has its own deadline, computed by the listing. */
const DEADLINE_FIRST =
  ' Antes de chamar, confira dentro_do_prazo_para_remarcar em listar_agendamentos_do_paciente: true, remarque, mesmo que o prazo para cancelar já tenha passado (com remarcar_so_no_mesmo_dia, só para outro horário livre do mesmo dia: consulte com apenas_esse_dia e, se nenhum servir, ofereça transferir_para_humano); false, não chame, explique a regra com gentileza e ofereça transferir_para_humano. Se o perfil não disser um prazo próprio para remarcar, vale também a política de cancelamento escrita.';

const rescheduleInput = z.object({
  agendamento: z.uuid(),
  novo_inicio: instant,
  para_quem: attendeeArg,
  confirmado: confirmed,
  profissional: professionalArg,
});

export function rescheduleTool(context: ToolContext) {
  return tool({
    description:
      'Remarca um agendamento para o horário que o paciente escolheu e confirmou (oferecido antes por consultar_horarios). Se o novo horário falhar, o original continua.' +
      DEADLINE_FIRST,
    inputSchema: rescheduleInput,
    execute: (args) => rescheduleOnce(context, args),
  });
}

async function rescheduleOnce(context: ToolContext, args: z.infer<typeof rescheduleInput>) {
  const { db, tenantId, contactId } = context;
  const { agendamento, novo_inicio, para_quem, confirmado, profissional } = args;
  const current = await db.withTenant(tenantId, (tx) =>
    tx.appointment.findFirst({
      where: { id: agendamento, contactId },
      include: { service: true, contact: true },
    }),
  );
  if (!current) return failure(AgendaError.appointmentNotFound);
  const startsAt = new Date(novo_inicio);
  const choice = { serviceId: current.serviceId, startsAt, confirmado, profissional };
  const gate = await gateOf(context, choice);
  if (gate.refusal) return gate.refusal;
  const writer = current.contact.name ?? undefined;
  const attendee = await attendeeName(context, { name: para_quem, writer });
  if (context.proposeOnly)
    return propose(context, {
      action: AgendaToolName.reschedule,
      appointmentId: agendamento,
      professionalId: gate.professionalId,
      attendeeName: attendee,
      startsAt: startsAt.toISOString(),
      service: withPeople(current.service.name, current.people),
      when: whenLabel(startsAt, context.timezone),
    });
  const move = {
    appointmentId: agendamento,
    professionalId: gate.professionalId,
    startsAt,
    attendeeName: attendee,
  };
  const { result, replay } = await moveTo(context, move);
  // H-301: the professional counted on that time, or did not expect this one.
  if (result.ok && soon(context.now, current.startsAt, startsAt))
    context.effects.visitNotice = VisitNotice.moved;
  return (await settle(context, result, { tool: AgendaToolName.reschedule, replay })).output;
}

const SOON_MS = 86_400_000;
const soon = (now: Date, ...times: Date[]): boolean =>
  times.some((time) => time.getTime() - now.getTime() < SOON_MS);

interface Move {
  attendeeName: string | undefined;
  appointmentId: string;
  professionalId: string | undefined;
  startsAt: Date;
}

/** The move itself, under the turn guard, keyed per version, appointment and new time. */
async function moveTo(context: ToolContext, move: Move) {
  const { db, tenantId, contactId, now } = context;
  const target = `${move.appointmentId}:${move.startsAt.toISOString()}`;
  const key = `${turnKey(context)}:${AgendaToolName.reschedule}:${target}`;
  const replay = await keyUsed(context, key);
  const result = await rescheduleAppointment(db, {
    ...move,
    tenantId,
    contactId,
    key,
    createdBy: AppointmentCreator.ai,
    now,
    calendar: await calendarOf(context),
    turn: turnOf(context),
  });
  return { result, replay };
}
