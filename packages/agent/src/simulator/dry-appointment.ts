import { MS_PER_DAY, MS_PER_MINUTE } from '@app/core';
import { AgendaError, AppointmentStatus } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import {
  failure,
  findService,
  professionalArg,
  slotOutput,
  NOT_OFFERED_REFUSAL,
  ToolError,
  wantedProfessional,
} from '../agenda-support.ts';
import { whenLabel } from '../proposal.ts';
import { AgendaToolName } from '../shared-tools.ts';
import { act, freeAt, type DryContext } from './dry-support.ts';

// H-129: the test patient holds one made-up appointment (the first visible service, three days
// ahead), so "remarcar" and "cancelar" can be rehearsed. It only exists in the tool outputs.

/** A fixed id the dry tools recognise; no row has it. */
export const DRY_APPOINTMENT_ID = '00000000-0000-4000-8000-000000000001';
export const SCHEDULED = AppointmentStatus.scheduled;
const DAYS_AHEAD = 3;
const MS_PER_HOUR = 3_600_000;
const FIRST = { createdAt: 'asc' } as const;

const confirmed = z
  .boolean()
  .describe('true só se o paciente já confirmou de forma explícita este horário');
const instant = z.iso.datetime({ offset: true });
const POLICY_FIRST =
  ' Antes de chamar, confira a política de cancelamento escrita no perfil e o aviso mínimo: fora de qualquer um dos dois, não chame; explique a regra com gentileza e ofereça transferir_para_humano.';

async function madeUp(context: DryContext) {
  const service = await context.db.withTenant(context.tenantId, (tx) =>
    tx.service.findFirst({ where: { active: true, visibleToPatient: true }, orderBy: FIRST }),
  );
  if (!service) return null;
  const ahead = context.now.getTime() + DAYS_AHEAD * MS_PER_DAY;
  const startsAt = new Date(Math.floor(ahead / MS_PER_HOUR) * MS_PER_HOUR);
  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * MS_PER_MINUTE);
  return { service, startsAt, endsAt };
}

type MadeUp = NonNullable<Awaited<ReturnType<typeof madeUp>>>;

const outputOf = (one: MadeUp, timezone: string, status: string = SCHEDULED) => ({
  id: DRY_APPOINTMENT_ID,
  servico: one.service.name,
  status,
  ...slotOutput({ start: one.startsAt, end: one.endsAt }, timezone),
});

function listTool(context: DryContext) {
  return tool({
    description: 'Lista os agendamentos futuros do paciente desta conversa.',
    inputSchema: z.object({}),
    execute: async () => {
      const one = await madeUp(context);
      return { agendamentos: one ? [outputOf(one, context.timezone)] : [] };
    },
  });
}

const rescheduleInput = z.object({
  agendamento: z.uuid(),
  novo_inicio: instant,
  confirmado: confirmed,
  profissional: professionalArg,
});

async function dryReschedule(context: DryContext, args: z.infer<typeof rescheduleInput>) {
  const one = args.agendamento === DRY_APPOINTMENT_ID ? await madeUp(context) : null;
  if (!one) return failure(AgendaError.appointmentNotFound);
  if (!args.confirmado) return failure(ToolError.notConfirmed);
  const startsAt = new Date(args.novo_inicio);
  const free = await context.db.withTenant(context.tenantId, async (tx) => {
    const wanted = await wantedProfessional(tx, args.profissional);
    const service = await findService(tx, one.service.id);
    if (!wanted.ok || !service) return null;
    const slot = { serviceId: service.id, durationMinutes: service.durationMinutes, startsAt };
    return freeAt(tx, { context, slot: { ...slot, professionalId: wanted.id } });
  });
  if (!free) return NOT_OFFERED_REFUSAL;
  const length = one.service.durationMinutes * MS_PER_MINUTE;
  const moved = { ...one, startsAt, endsAt: new Date(startsAt.getTime() + length) };
  const proposal = {
    action: AgendaToolName.reschedule,
    appointmentId: DRY_APPOINTMENT_ID,
    professionalId: free.professionalId,
    startsAt: startsAt.toISOString(),
    service: one.service.name,
    when: whenLabel(startsAt, context.timezone),
  };
  return act(context, proposal, { agendamento: outputOf(moved, context.timezone) });
}

async function dryCancel(context: DryContext, args: { agendamento: string; confirmado: boolean }) {
  const one = args.agendamento === DRY_APPOINTMENT_ID ? await madeUp(context) : null;
  if (!one) return failure(AgendaError.appointmentNotFound);
  if (!args.confirmado) return failure(ToolError.notConfirmed);
  const proposal = {
    action: AgendaToolName.cancel,
    appointmentId: DRY_APPOINTMENT_ID,
    service: one.service.name,
    when: whenLabel(one.startsAt, context.timezone),
  };
  const cancelled = outputOf(one, context.timezone, AppointmentStatus.cancelled);
  return act(context, proposal, { agendamento: cancelled });
}

/** Listing, moving and cancelling the made-up appointment. */
export function dryAppointmentTools(context: DryContext) {
  return {
    [AgendaToolName.list]: listTool(context),
    [AgendaToolName.reschedule]: tool({
      description:
        'Remarca um agendamento para o horário que o paciente escolheu e confirmou (oferecido antes por consultar_horarios). Se o novo horário falhar, o original continua.' +
        POLICY_FIRST,
      inputSchema: rescheduleInput,
      execute: (args) => dryReschedule(context, args),
    }),
    [AgendaToolName.cancel]: tool({
      description:
        'Cancela um agendamento do paciente depois que ele confirmou o cancelamento.' +
        POLICY_FIRST,
      inputSchema: z.object({
        agendamento: z.uuid(),
        motivo: z.string().optional(),
        confirmado: confirmed,
      }),
      execute: (args) => dryCancel(context, args),
    }),
  };
}
