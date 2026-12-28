import * as z from 'zod';
import { looksLikeName, MAX_NAME_LENGTH, NAME_TARGET } from './contact-name.ts';
import type { ToolContext } from './tools.ts';

// H-155: who is attended when it is not the contact who writes. A name only: it passes the same
// check as the contact's name (a few words of letters, no health wording) or it is dropped.

export const attendeeArg = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .optional()
  .describe(
    'Nome de quem será atendido, quando não é quem escreve (ex.: a mãe de quem escreve). Só o nome; omita quando a pessoa marca para si. Com para_duas_pessoas, os dois nomes (ex.: "Carlos e Ana").',
  );

const norm = (name: string): string => name.trim().toLowerCase();

/** The attendee name to store, or undefined: absent, not a name, health wording or the writer's own. */
export async function attendeeName(
  context: Pick<ToolContext, 'health'>,
  asked: { name: string | undefined; writer: string | undefined },
): Promise<string | undefined> {
  const { name, writer } = asked;
  if (!name || !looksLikeName(name) || norm(name) === norm(writer ?? '')) return undefined;
  return (await context.health(name, NAME_TARGET)) ? undefined : name.trim();
}
