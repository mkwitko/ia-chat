import { MS_PER_DAY, addDays, zonedToUtc, type LocalDate } from '@app/core';
import {
  AgendaToolName,
  failure,
  findService,
  serviceMissing,
  ToolError,
  windowLabel,
} from '@app/agent';
import { propose } from './propose.ts';
import { conversationPreferences } from '@app/agent';
import { joinWaitlist, type DayPeriod } from '@app/db';
import { DAYS, dayIndex, Period, PERIOD_WORDS } from './fact-tool.ts';
import { TURN_CHANGED, turnOf } from './turn-guard.ts';
import { tool } from 'ai';
import * as z from 'zod';
import type { ToolContext } from './tools.ts';
import { entryPersisted, notPersisted } from './verify.ts';

// M-09 (spec 05, "Lista de espera"): the client asks to be told when an earlier slot opens.
// The request is only written after the client confirmed the service and the dates.

/** Longest request window: past that the client should just book (hypothesis, README). */
export const MAX_WAIT_DAYS = 60;

export const WaitlistError = { invalidRange: 'periodo_invalido' } as const;

const NOTICE =
  'Se abrir um horário nesse período, o cliente recebe uma mensagem e fica com ele quem confirmar primeiro. Não prometa que vai abrir.';

const day = z.iso.date().describe('AAAA-MM-DD, no fuso do consultório');

function localDate(iso: string): LocalDate {
  const [year = 0, month = 0, dayOfMonth = 0] = iso.split('-').map(Number);
  return { year, month, day: dayOfMonth };
}

const inputSchema = z.object({
  servico: z.string().min(1),
  de: day,
  ate: day,
  periodos: z
    .array(z.enum(PERIOD_WORDS))
    .max(PERIOD_WORDS.length)
    .optional()
    .describe('só os períodos que o cliente disse aceitar; omita se aceita qualquer'),
  dias: z
    .array(z.enum(DAYS))
    .max(DAYS.length)
    .optional()
    .describe('só os dias da semana que o cliente disse aceitar; omita se aceita qualquer'),
  confirmado: z.boolean().describe('true só se o cliente confirmou o serviço e o período'),
});

export function waitlistTool(context: ToolContext) {
  const { db, tenantId, contactId, now, timezone } = context;
  return tool({
    description:
      'Coloca o cliente na lista de espera de um serviço, para ser avisado se abrir um horário entre duas datas (por exemplo, mais cedo do que os horários oferecidos). Só chame depois que o cliente confirmar o serviço e o período.',
    inputSchema,
    execute: async ({ servico, de, ate, periodos, dias, confirmado }) => {
      if (!confirmado) return failure(ToolError.notConfirmed);
      const service = await db.withTenant(tenantId, (tx) => findService(tx, servico));
      if (!service) return serviceMissing;
      const start = zonedToUtc(localDate(de), 0, timezone);
      const windowStart = start > now ? start : now;
      const windowEnd = zonedToUtc(addDays(localDate(ate), 1), 0, timezone);
      const days = (windowEnd.getTime() - windowStart.getTime()) / MS_PER_DAY;
      if (days <= 0 || days > MAX_WAIT_DAYS) return failure(WaitlistError.invalidRange);
      const accepts = await acceptedTimes(context, { periodos, dias });
      if (context.proposeOnly)
        return proposeWait(context, { service, from: windowStart, to: windowEnd, accepts });
      const entry = await joinWaitlist(db, {
        tenantId,
        contactId,
        serviceId: service.id,
        windowStart,
        windowEnd,
        ...accepts,
        turn: turnOf(context),
      });
      if (!entry) return TURN_CHANGED;
      // H-124: said as done only if the entry is there when read back.
      if (!(await entryPersisted(context, entry.id)))
        return notPersisted(context, AgendaToolName.waitlist);
      return { lista_de_espera: { servico: service.name, de, ate, aviso: NOTICE } };
    },
  });
}

interface Accepts {
  periods: DayPeriod[];
  weekdays: number[];
}

/**
 * H-131: the periods and days the client said for this request; what is not said comes from the
 * client's file or what they said before (JOR-03, H-127). Empty means any.
 */
async function acceptedTimes(
  context: ToolContext,
  said: Pick<z.infer<typeof inputSchema>, 'periodos' | 'dias'>,
): Promise<Accepts> {
  const known = await context.db.withTenant(context.tenantId, (tx) =>
    conversationPreferences(tx, { conversationId: context.conversationId, now: context.now }),
  );
  return {
    periods: said.periodos?.map((word) => Period[word]) ?? (known.period ? [known.period] : []),
    weekdays: said.dias?.map(dayIndex) ?? [...known.weekdays],
  };
}

interface WaitProposal {
  service: { id: string; name: string };
  from: Date;
  to: Date;
  accepts: Accepts;
}

/** H-84: the waitlist entry the approval makes; the label shows the last day, not the midnight after. */
function proposeWait(context: ToolContext, { service, from, to, accepts }: WaitProposal) {
  return propose(context, {
    action: AgendaToolName.waitlist,
    serviceId: service.id,
    windowStart: from.toISOString(),
    windowEnd: to.toISOString(),
    ...accepts,
    service: service.name,
    when: windowLabel({ from, to: new Date(to.getTime() - 1) }, context.timezone),
  });
}
