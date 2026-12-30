import { AFTER_BOOKING } from '@app/ai';
import { Feature, withPeople } from '@app/core';
import { AppointmentCreator, bookAppointment, type BookRequest } from '@app/db';
import { tool, type ToolSet } from 'ai';
import * as z from 'zod';
import {
  calendarOf,
  findService,
  forTwoArg,
  peopleOf,
  professionalArg,
  serviceMissing,
  AgendaToolName,
  availabilityTool,
  PROPOSAL_KEY,
  isDone,
  whenLabel,
} from '@app/agent';
import { attendeeArg, attendeeName } from './attendee.ts';
import { rescheduleTool } from './reschedule-tool.ts';
import { oncePerTurn } from './book-once.ts';
import { propose } from './propose.ts';
import { cancelTool, confirmTool, listTool } from './appointment-tools.ts';
import type { ToolContext } from './tools.ts';
import { waitlistTool } from './waitlist-tool.ts';
import { TURN_CHANGED, turnKey, turnOf, writeInTurn } from './turn-guard.ts';
import { bookingLinkTools } from './booking-link-tool.ts';
import { ASK_NAME_FIRST, bookingName, nameScene } from './contact-name.ts';
import { bookingStarted, keyUsed, settle } from './verify.ts';
import { sideRequestOpen } from './side-request.ts';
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
  para_quem: attendeeArg,
  confirmado: confirmed,
  para_duas_pessoas: forTwoArg,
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
  const { servico, inicio, nome_paciente, para_quem, confirmado, profissional } = args;
  const forTwo = args.para_duas_pessoas;
  const service = await db.withTenant(tenantId, (tx) => findService(tx, servico));
  if (!service) return serviceMissing;
  const name = bookingName(nome_paciente, await nameScene(context));
  if (name === undefined) return ASK_NAME_FIRST;
  const attendee = await attendeeName(context, { name: para_quem, writer: name });
  const startsAt = new Date(inicio);
  const choice = { serviceId: service.id, startsAt, confirmado, profissional };
  const gate = await gateOf(context, choice);
  if (gate.refusal) return gate.refusal;
  // H-273: a slot offered to the couple stays a couple's when the call forgets to say so.
  const people = forTwo === undefined ? gate.people : peopleOf(forTwo);
  if (!(await rememberName(context, name))) return TURN_CHANGED;
  if (context.proposeOnly) {
    await bookingStarted(context);
    return afterProposal(
      context,
      propose(context, {
        action: AgendaToolName.book,
        serviceId: service.id,
        professionalId: gate.professionalId,
        attendeeName: attendee,
        people,
        startsAt: startsAt.toISOString(),
        service: withPeople(service.name, people),
        when: whenLabel(startsAt, context.timezone),
      }),
    );
  }
  const slot = {
    serviceId: service.id,
    professionalId: gate.professionalId,
    startsAt,
    attendeeName: attendee,
    people,
  };
  return booked(context, await book(context, slot));
}

/**
 * H-118 (lab idosa-educada, mensagens-picadas): in approve mode the side request was never passed
 * on, because only a real booking carried the reminder. A proposal carries it too.
 */
async function afterProposal(context: ToolContext, proposed: ReturnType<typeof propose>) {
  return PROPOSAL_KEY in proposed ? { ...proposed, ...(await sideRequestStep(context)) } : proposed;
}

/** H-294: only when the assistant left a request for the professional to answer. */
const sideRequestStep = async (context: ToolContext) =>
  (await sideRequestOpen(context)) ? { proximo_passo: AFTER_BOOKING } : {};

/** The booking's receipt (H-124) and the side-request reminder. */
async function booked(context: ToolContext, written: Written) {
  const { receipt, output } = await settle(context, written.result, {
    tool: AgendaToolName.book,
    replay: written.replay,
  });
  if (!isDone(receipt)) return output;
  return { ...output, ...(await sideRequestStep(context)) };
}

type Written = Awaited<ReturnType<typeof book>>;
type BookSlot = Pick<
  BookRequest,
  'serviceId' | 'professionalId' | 'startsAt' | 'attendeeName' | 'people'
>;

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
