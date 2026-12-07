import { OK } from '@app/agent';
import {
  cleanBirthDate,
  Feature,
  HEARD_FROM_OPTIONS,
  missingFields,
  PreregField,
  type HeardFrom,
  type PreregContact,
} from '@app/core';
import { readFeatures, type Tx } from '@app/db';
import { tool } from 'ai';
import * as z from 'zod';
import { looksLikeName, MAX_NAME_LENGTH, NAME_TARGET } from './contact-name.ts';
import type { ToolContext } from './tools.ts';
import { TURN_CHANGED, writeInTurn } from './turn-guard.ts';

// Research 09 #15 (H-110): administrative pre-registration after a booking. Optional, once,
// skippable; never a complaint or history. Values are stored on the contact and never logged.

const FIELD_WORDS = {
  [PreregField.fullName]: 'o nome completo',
  [PreregField.birthDate]: 'a data de nascimento',
  [PreregField.heardFrom]: 'como conheceu o consultório',
} as const satisfies Record<PreregField, string>;

/** An earlier reply of this conversation already asked (once, then never; H-95/H-99 pattern). */
export const PREREG_WORD = /data de nascimento|como (você |voce )?(nos |me )?conheceu/i;

export interface PreregistrationInput {
  /** The owner's chosen fields; empty when the feature is off. */
  configured: readonly PreregField[];
  /** The contact already has an appointment: the pre-registration is for newcomers. */
  returning: boolean;
  asked: boolean;
  nameAsked: boolean;
}

/** The configured fields when the feature is on for the tenant now (plan and owner switch). */
export async function configuredFields(tx: Tx, tenantId: string): Promise<PreregField[]> {
  const states = await readFeatures(tx, tenantId);
  const on = states.some((s) => s.feature === Feature.patientPreregistration && s.enabled);
  if (!on) return [];
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { preregistrationFields: true },
  });
  return tenant.preregistrationFields;
}

/** What the prompt may ask now, in words: empty for a returning contact or after one ask. */
export function fieldsToAsk(input: PreregistrationInput, contact: PreregContact): string[] {
  if (input.returning || input.asked) return [];
  return missingFields(input.configured, contact)
    .filter((field) => !(field === PreregField.fullName && input.nameAsked))
    .map((field) => FIELD_WORDS[field]);
}

const heardFrom = z
  .enum(HEARD_FROM_OPTIONS as [HeardFrom, ...HeardFrom[]])
  .describe('referral=indicação de alguém, passing_by=passou em frente ao consultório');

interface Said {
  nome_completo?: string | undefined;
  data_nascimento?: string | undefined;
  como_conheceu?: HeardFrom | undefined;
}

interface Columns {
  name?: string;
  birthDate?: Date;
  heardFrom?: HeardFrom;
}

async function cleanName(name: string | undefined, context: ToolContext) {
  if (!name || !looksLikeName(name)) return undefined;
  return (await context.health(name, NAME_TARGET)) ? undefined : name;
}

/** Only the allowed fields, only valid values; the model's other words never reach the record. */
async function cleaned(
  said: Said,
  { allowed, context }: { allowed: readonly PreregField[]; context: ToolContext },
): Promise<Columns> {
  const allows = (field: PreregField) => allowed.includes(field);
  const name = allows(PreregField.fullName) ? await cleanName(said.nome_completo, context) : null;
  const born = allows(PreregField.birthDate) ? (said.data_nascimento ?? '') : '';
  const birth = cleanBirthDate(born, context.now);
  return {
    ...(name ? { name } : {}),
    ...(birth ? { birthDate: new Date(`${birth}T00:00:00Z`) } : {}),
    ...(said.como_conheceu && allows(PreregField.heardFrom)
      ? { heardFrom: said.como_conheceu }
      : {}),
  };
}

/** Saves only what the patient said and the owner allowed; invalid values are dropped. */
export function preregistrationTool(context: ToolContext, allowed: readonly PreregField[]) {
  return tool({
    description:
      'Registra o cadastro opcional do paciente, só com o que ele disse: nome completo, data de nascimento e como conheceu o consultório. Nunca registre queixa, histórico ou saúde.',
    inputSchema: z.object({
      nome_completo: z.string().min(1).max(MAX_NAME_LENGTH).optional(),
      data_nascimento: z.string().describe('AAAA-MM-DD').optional(),
      como_conheceu: heardFrom.optional(),
    }),
    execute: async (said) => {
      const data = await cleaned(said, { allowed, context });
      if (Object.keys(data).length === 0) return OK;
      const written = await writeInTurn(context, (tx) =>
        tx.contact.update({ where: { id: context.contactId }, data }),
      );
      return written ? OK : TURN_CHANGED;
    },
  });
}
