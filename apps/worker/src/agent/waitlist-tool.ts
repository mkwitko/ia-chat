import { MS_PER_DAY, addDays, localParts, zonedToUtc, type LocalDate } from '@app/core';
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

/** H-188: window used when the client gives no dates ("me coloca na lista"): today onward. */
export const DEFAULT_WAIT_DAYS = 30;

const ISO_DATE_LENGTH = 'AAAA-MM-DD'.length;

export const WaitlistError = { invalidRange: 'periodo_invalido' } as const;

const NOTICE =
  'Se abrir um horário nesse período, o cliente recebe uma mensagem e fica com ele quem confirmar primeiro. Não prometa que vai abrir.';

const day = z.iso.date().describe('AAAA-MM-DD, no fuso do consultório');

function isoOf({ year, month, day: dayOfMonth }: LocalDate): string {
  return new Date(Date.UTC(year, month - 1, dayOfMonth)).toISOString().slice(0, ISO_DATE_LENGTH);
}

function localDate(iso: string): LocalDate {
  const [year = 0, month = 0, dayOfMonth = 0] = iso.split('-').map(Number);
  return { year, month, day: dayOfMonth };
}

const inputSchema = z.object({
  servico: z.string().min(1),
  de: day.optional().describe('só se o cliente disse a partir de quando; omita (padrão: hoje)'),
  ate: day.optional().describe('só se o cliente disse até quando; omita (padrão: 30 dias)'),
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
  confirmado: z
    .boolean()
    .describe(
      'true se o cliente confirmou o serviço e o período; um pedido claro como "pode me colocar na lista, só sábado de manhã" já é a confirmação',
    ),
});

export function waitlistTool(context: ToolContext) {
  const { db, tenantId, contactId } = context;
  return tool({
    description:
      'Coloca o cliente na lista de espera de um serviço, para ser avisado se abrir um horário (por exemplo, mais cedo do que os horários oferecidos). Não pergunte datas: se o cliente não deu datas, a ferramenta usa de hoje até 30 dias (omita de e ate); passe só periodos e dias quando ele os disse. Só chame depois que o cliente confirmar o serviço e o período (pedido claro, como "pode me colocar na lista, só sábado de manhã", conta).',
    inputSchema,
    execute: async ({ servico, de, ate, periodos, dias, confirmado }) => {
      if (!confirmado) return failure(ToolError.notConfirmed);
      const service = await db.withTenant(tenantId, (tx) => findService(tx, servico));
      if (!service) return serviceMissing;
      const { from, last, windowStart, windowEnd } = waitWindow(context, { de, ate });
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
      return {
        lista_de_espera: {
          servico: service.name,
          de: isoOf(from),
          ate: isoOf(last),
          aviso: NOTICE,
        },
      };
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

/** H-188: the client's dates, or today and the default window; the start never goes before now. */
function waitWindow(
  { now, timezone }: ToolContext,
  said: { de: string | undefined; ate: string | undefined },
) {
  const from = said.de ? localDate(said.de) : localParts(now, timezone);
  const last = said.ate ? localDate(said.ate) : addDays(from, DEFAULT_WAIT_DAYS - 1);
  const start = zonedToUtc(from, 0, timezone);
  return {
    from,
    last,
    windowStart: start > now ? start : now,
    windowEnd: zonedToUtc(addDays(last, 1), 0, timezone),
  };
}
