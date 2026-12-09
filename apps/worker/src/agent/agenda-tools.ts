import { AFTER_BOOKING } from '@app/ai';
import { Feature } from '@app/core';
import {
  AgendaError,
  AppointmentCreator,
  bookAppointment,
  rescheduleAppointment,
  type BookRequest,
} from '@app/db';
import { tool, type ToolSet } from 'ai';
import * as z from 'zod';
import {
  calendarOf,
  failure,
  findService,
  professionalArg,
  serviceMissing,
  AgendaToolName,
  availabilityTool,
  PROPOSAL_KEY,
  isDone,
  whenLabel,
} from '@app/agent';
import { oncePerTurn } from './book-once.ts';
import { propose } from './propose.ts';
import { cancelTool, confirmTool, listTool, POLICY_FIRST } from './appointment-tools.ts';
import type { ToolContext } from './tools.ts';
import { waitlistTool } from './waitlist-tool.ts';
import { depositHold, depositOutput } from './deposit.ts';
import { TURN_CHANGED, turnKey, turnOf, writeInTurn } from './turn-guard.ts';
import { bookingLinkTools } from './booking-link-tool.ts';
import { ASK_NAME_FIRST, bookingName, nameScene } from './contact-name.ts';
import { bookingStarted, keyUsed, settle } from './verify.ts';
import { confirmed, gateOf, instant } from './slot-gate.ts';

// Agenda plan tools (spec 04, "Ferramentas"; spec 05). Booking, moving and cancelling happen
// only after the patient confirmed a slot offered in an earlier turn; the code checks it.

export { AgendaToolName };

const MAX_NAME_LENGTH = 80;

export function agendaTools(context: ToolContext, features: ReadonlySet<Feature>): ToolSet {
  return {
    [AgendaToolName.availability]: availabilityTool(context),
    [AgendaToolName.book]: bookTool(context),
    [AgendaToolName.reschedule]: rescheduleTool(context),
    [AgendaToolName.cancel]: cancelTool(context),
    [AgendaToolName.confirm]: confirmTool(context),
    [AgendaToolName.list]: listTool(context),
    ...bookingLinkTools(context, context.bookingLink),
    // H-56, H-116: the waitlist is Consultório and above.
    ...(features.has(Feature.waitlist) ? { [AgendaToolName.waitlist]: waitlistTool(context) } : {}),
  };
}

const bookInput = z.object({
  servico: z.string().min(1),
  inicio: instant,
  nome_paciente: z
    .string()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .describe(
      'Nome completo de quem está escrevendo, mesmo quando marca para outra pessoa (mãe, filho): é o nome do contato.',
    ),
  confirmado: confirmed,
  profissional: professionalArg,
});

function bookTool(context: ToolContext) {
  return tool({
    description:
      'Agenda o horário que o paciente escolheu e confirmou. O horário precisa ter sido oferecido em uma mensagem anterior (por consultar_horarios ou pelo aviso da lista de espera).',
    inputSchema: bookInput,
    execute: (args) => oncePerTurn(context, () => bookOnce(context, args)),
  });
}

async function bookOnce(context: ToolContext, args: z.infer<typeof bookInput>) {
  const { db, tenantId } = context;
  const { servico, inicio, nome_paciente, confirmado, profissional } = args;
  const service = await db.withTenant(tenantId, (tx) => findService(tx, servico));
  if (!service) return serviceMissing;
  const name = bookingName(nome_paciente, await nameScene(context));
  if (name === undefined) return ASK_NAME_FIRST;
  const startsAt = new Date(inicio);
  const choice = { serviceId: service.id, startsAt, confirmado, profissional };
  const gate = await gateOf(context, choice);
  if (gate.refusal) return gate.refusal;
  if (!(await rememberName(context, name))) return TURN_CHANGED;
  if (context.proposeOnly) {
    await bookingStarted(context);
    return afterProposal(
      propose(context, {
        action: AgendaToolName.book,
        serviceId: service.id,
        professionalId: gate.professionalId,
        startsAt: startsAt.toISOString(),
        service: service.name,
        when: whenLabel(startsAt, context.timezone),
      }),
    );
  }
  const deposit = await depositHold(context, service);
  const slot = { serviceId: service.id, professionalId: gate.professionalId, startsAt };
  return booked(context, await book(context, { ...slot, deposit }), deposit);
}

/**
 * H-118 (lab idosa-educada, mensagens-picadas): in approve mode the side request was never passed
 * on, because only a real booking carried the reminder. A proposal carries it too.
 */
function afterProposal(proposed: ReturnType<typeof propose>) {
  return PROPOSAL_KEY in proposed ? { ...proposed, proximo_passo: AFTER_BOOKING } : proposed;
}

/** The booking's receipt (H-124), the side-request reminder and, with a deposit, its Pix. */
async function booked(context: ToolContext, written: Written, deposit: BookSlot['deposit']) {
  const { receipt, output } = await settle(context, written.result, {
    tool: AgendaToolName.book,
    replay: written.replay,
  });
  if (!isDone(receipt)) return output;
  const done = { ...output, proximo_passo: AFTER_BOOKING };
  return deposit ? { ...done, ...(await depositOutput(context, receipt.appointment.id)) } : done;
}

type Written = Awaited<ReturnType<typeof book>>;
type BookSlot = Pick<BookRequest, 'serviceId' | 'professionalId' | 'startsAt' | 'deposit'>;

/** The booking itself, under the turn guard (the write re-checks turn_version, spec 03). */
async function book(context: ToolContext, slot: BookSlot) {
  const { db, tenantId, contactId, now } = context;
  const key = `${turnKey(context)}:${AgendaToolName.book}:${slot.startsAt.toISOString()}`;
  const replay = await keyUsed(context, key);
  const result = await bookAppointment(db, {
    ...slot,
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

function rememberName(context: ToolContext, name: string) {
  const { contactId } = context;
  return writeInTurn(context, (tx) =>
    tx.contact.updateMany({ where: { id: contactId, name: null }, data: { name } }),
  );
}

function rescheduleTool(context: ToolContext) {
  const { db, tenantId, contactId } = context;
  return tool({
    description:
      'Remarca um agendamento para o horário que o paciente escolheu e confirmou (oferecido antes por consultar_horarios). Se o novo horário falhar, o original continua.' +
      POLICY_FIRST,
    inputSchema: z.object({
      agendamento: z.uuid(),
      novo_inicio: instant,
      confirmado: confirmed,
      profissional: professionalArg,
    }),
    execute: async ({ agendamento, novo_inicio, confirmado, profissional }) => {
      const current = await db.withTenant(tenantId, (tx) =>
        tx.appointment.findFirst({
          where: { id: agendamento, contactId },
          include: { service: true },
        }),
      );
      if (!current) return failure(AgendaError.appointmentNotFound);
      const startsAt = new Date(novo_inicio);
      const choice = { serviceId: current.serviceId, startsAt, confirmado, profissional };
      const gate = await gateOf(context, choice);
      if (gate.refusal) return gate.refusal;
      if (context.proposeOnly)
        return propose(context, {
          action: AgendaToolName.reschedule,
          appointmentId: agendamento,
          professionalId: gate.professionalId,
          startsAt: startsAt.toISOString(),
          service: current.service.name,
          when: whenLabel(startsAt, context.timezone),
        });
      const move = { appointmentId: agendamento, professionalId: gate.professionalId, startsAt };
      const { result, replay } = await moveTo(context, move);
      return (await settle(context, result, { tool: AgendaToolName.reschedule, replay })).output;
    },
  });
}

interface Move {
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
