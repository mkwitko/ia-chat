import { PROPOSAL_KEY } from '@app/agent';
import type { ToolContext } from './tools.ts';

/** Key of every refusal the tools return (`failure`). */
const ERROR_KEY = 'erro';

/**
 * H-119 (lab mensagens-picadas): at most one booking per turn. A repeat call gets the first
 * result back with a note, never a refusal the model reads as "not booked".
 */
const BOOKED_ALREADY =
  'agendar já foi chamado nesta resposta e este é o resultado; não chame de novo e responda conforme ele.';

export async function oncePerTurn(
  context: Pick<ToolContext, 'effects'>,
  run: () => Promise<object>,
) {
  const first = context.effects.booking;
  if (first && !dropped(first, context)) return { ...first, aviso: BOOKED_ALREADY };
  const result = await run();
  if (!(ERROR_KEY in result)) context.effects.booking = result;
  return result;
}

/**
 * H-121: approve mode; the retry of a refused reply drops its proposal (respond.ts `onAttempt`),
 * so the draft would go out without it. A dropped proposal is proposed again.
 */
const dropped = (first: object, { effects }: Pick<ToolContext, 'effects'>): boolean =>
  PROPOSAL_KEY in first && !effects.proposal;
