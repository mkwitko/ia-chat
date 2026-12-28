import { AFTER_BOOKING } from '@app/ai';
import { MS_PER_MINUTE, ONE_PERSON, withPeople } from '@app/core';
import { Autonomy, type Db } from '@app/db';
import { tool, type ToolSet } from 'ai';
import { randomUUID } from 'node:crypto';
import * as z from 'zod';
import { availabilityTool } from '../agenda-availability.ts';
import {
  failure,
  findService,
  forTwoArg,
  peopleOf,
  professionalArg,
  serviceMissing,
  slotOutput,
  NOT_OFFERED_REFUSAL,
  ToolError,
  wantedProfessional,
} from '../agenda-support.ts';
import type { AgentInput } from '../input.ts';
import { whenLabel } from '../proposal.ts';
import {
  AgendaToolName,
  handoffTool,
  ToolName,
  unansweredTool,
  type ToolEffects,
} from '../shared-tools.ts';
import { dryAppointmentTools, SCHEDULED } from './dry-appointment.ts';
import { act, freeAt, type DryContext } from './dry-support.ts';

// Spec 10, "Simulador", and H-129: nothing here writes. Handoff and unanswered only mark what
// would happen; the agenda is read for real (no offers recorded); booking, moving and cancelling
// run as a rehearsal and show what they would do.

const MAX_NAME_LENGTH = 80;
const confirmed = z
  .boolean()
  .describe('true só se o paciente já confirmou de forma explícita este horário');
const instant = z.iso.datetime({ offset: true });

const bookInput = z.object({
  servico: z.string().min(1),
  inicio: instant,
  nome_paciente: z.string().min(1).max(MAX_NAME_LENGTH),
  confirmado: confirmed,
  para_duas_pessoas: forTwoArg,
  profissional: professionalArg,
});

interface DryVisit {
  service: { name: string; durationMinutes: number };
  people: number;
  startsAt: Date;
  professionalName: string;
}

function bookedOutput(visit: DryVisit, timezone: string) {
  const { service, people, startsAt, professionalName } = visit;
  const end = new Date(startsAt.getTime() + service.durationMinutes * people * MS_PER_MINUTE);
  return {
    agendamento: {
      id: randomUUID(),
      servico: service.name,
      profissional: professionalName,
      status: SCHEDULED,
      ...(people > ONE_PERSON ? { pessoas: people } : {}),
      ...slotOutput({ start: startsAt, end }, timezone),
    },
    proximo_passo: AFTER_BOOKING,
  };
}

async function dryBook(context: DryContext, args: z.infer<typeof bookInput>) {
  if (!args.confirmado) return failure(ToolError.notConfirmed);
  const startsAt = new Date(args.inicio);
  const people = peopleOf(args.para_duas_pessoas);
  const checked = await context.db.withTenant(context.tenantId, async (tx) => {
    const service = await findService(tx, args.servico);
    if (!service) return { refusal: serviceMissing };
    const wanted = await wantedProfessional(tx, args.profissional);
    if (!wanted.ok) return { refusal: wanted.refusal };
    const slot = {
      serviceId: service.id,
      durationMinutes: service.durationMinutes,
      people,
      startsAt,
    };
    const free = await freeAt(tx, { context, slot: { ...slot, professionalId: wanted.id } });
    return free ? { service, free } : { refusal: NOT_OFFERED_REFUSAL };
  });
  if ('refusal' in checked) return checked.refusal;
  const { service, free } = checked;
  const visit = { service, people, startsAt, professionalName: free.professionalName };
  const done = bookedOutput(visit, context.timezone);
  const proposal = {
    action: AgendaToolName.book,
    serviceId: service.id,
    professionalId: free.professionalId,
    people,
    startsAt: startsAt.toISOString(),
    service: withPeople(service.name, people),
    when: whenLabel(startsAt, context.timezone),
  };
  return act(context, proposal, done);
}

function dryBookTool(context: DryContext) {
  return tool({
    description:
      'Agenda o horário que o paciente escolheu e confirmou. O horário precisa ter sido oferecido em uma mensagem anterior por consultar_horarios.',
    inputSchema: bookInput,
    execute: (args) => dryBook(context, args),
  });
}

/** Every tool of the simulator for one turn. */
export function simulatorTools(
  db: Db,
  { input, now, effects }: { input: AgentInput; now: Date; effects: ToolEffects },
): ToolSet {
  const essential = {
    [ToolName.handoff]: handoffTool(effects),
    [ToolName.unanswered]: unansweredTool(() => Promise.resolve(), effects),
  };
  if (input.state.nextDayOnly) return essential;
  // record: false leaves no offered slots behind; the conversation id is never stored.
  const offers = { db, tenantId: input.tenantId, conversationId: randomUUID(), now };
  const context: DryContext = {
    db,
    tenantId: input.tenantId,
    now,
    timezone: input.timezone,
    approve: input.autonomy === Autonomy.approve,
    effects,
  };
  return {
    ...essential,
    [AgendaToolName.availability]: availabilityTool(offers, false),
    [AgendaToolName.book]: dryBookTool(context),
    ...dryAppointmentTools(context),
  };
}
