import { failure, findService, OK, serviceMissing } from '@app/agent';
import { DayPeriod, FactKind, type FactValue } from '@app/core';
import { recordPatientFacts } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import { nameScene } from './contact-name.ts';
import { TURN_CHANGED, writeInTurn } from './turn-guard.ts';
import type { ToolContext } from './tools.ts';

// JOR-03 (H-127): the patient's operational memory. Only enumerated values (period, weekdays, a
// registered service), only what the patient said about himself, under the turn guard. Nothing
// of health: there is no kind for it and no free-text argument.

export const PERIOD_WORDS = ['manha', 'tarde', 'noite'] as const;
type PeriodWord = (typeof PERIOD_WORDS)[number];
export const Period: Readonly<Record<PeriodWord, DayPeriod>> = {
  manha: DayPeriod.morning,
  tarde: DayPeriod.afternoon,
  noite: DayPeriod.evening,
};
/** Index = weekday, 0 = Sunday. */
export const DAYS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'] as const;
type DayWord = (typeof DAYS)[number];

const MAX_SERVICE_NAME = 80;

export const FactToolError = { notSaid: 'preferencia_nao_dita' } as const;
const NOT_SAID = {
  ...failure(FactToolError.notSaid),
  instrucao:
    'O paciente não disse esse período ou dia. Só registre a preferência que ele disser sobre ele mesmo.',
};

export const factInputSchema = z
  .object({
    periodo: z.enum(PERIOD_WORDS).optional(),
    dias: z.array(z.enum(DAYS)).min(1).max(DAYS.length).optional(),
    servico: z
      .string()
      .min(1)
      .max(MAX_SERVICE_NAME)
      .optional()
      .describe('nome de um serviço cadastrado'),
  })
  .strict()
  .refine((input) => Object.values(input).some((value) => value !== undefined));
type Input = z.infer<typeof factInputSchema>;

/** Greetings are not preferences: "boa tarde" says nothing about the afternoon. */
const GREETINGS = /\b(bom dia|boa tarde|boa noite)\b/g;
const normalized = (text: string) =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll(GREETINGS, '');

/** Every period or day word in the call appears in what the patient wrote. */
async function saidByPatient(context: ToolContext, { periodo, dias = [] }: Input) {
  const words = [...(periodo ? [periodo] : []), ...dias];
  if (words.length === 0) return true;
  const { messages } = await nameScene(context);
  const text = normalized(messages.flatMap((one) => (one.patient ? [one.text] : [])).join(' '));
  return words.every((word) => text.includes(word));
}

export const dayIndex = (day: DayWord) => DAYS.indexOf(day);

function timeValues({ periodo, dias }: Input): FactValue[] {
  return [
    ...(periodo ? [{ kind: FactKind.preferredPeriod, period: Period[periodo] } as const] : []),
    ...(dias
      ? [
          {
            kind: FactKind.preferredWeekdays,
            weekdays: [...new Set(dias.map(dayIndex))].toSorted((a, b) => a - b),
          },
        ]
      : []),
  ];
}

export function factTool(context: ToolContext) {
  const { db, tenantId, contactId, now } = context;
  return tool({
    description:
      'Guarda a preferência que o paciente disse sobre ele mesmo: período, dias da semana ou serviço de interesse.',
    inputSchema: factInputSchema,
    execute: async (input) => {
      if (!(await saidByPatient(context, input))) return NOT_SAID;
      const service = input.servico
        ? await db.withTenant(tenantId, (tx) => findService(tx, input.servico ?? ''))
        : undefined;
      if (input.servico && !service) return serviceMissing;
      // Approve mode (H-84) records it too, like the other contact records (H-125): it is not an
      // action on the patient, and the file shows it with "Remover".
      const values: FactValue[] = [
        ...timeValues(input),
        ...(service ? [{ kind: FactKind.serviceInterest, serviceId: service.id } as const] : []),
      ];
      const written = await writeInTurn(context, (tx) =>
        recordPatientFacts(tx, { tenantId, contactId, values, now }),
      );
      return written ? OK : TURN_CHANGED;
    },
  });
}
