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

/**
 * H-122 (review item 16): the turn's booking is a promise installed before any await, so two
 * parallel calls in one step chain on it instead of both reading "nothing booked yet".
 */
export function oncePerTurn(
  context: Pick<ToolContext, 'effects'>,
  run: () => Promise<object>,
): Promise<object> {
  const previous = (context.effects.booking ?? Promise.resolve(undefined)).catch(() => undefined);
  const next = previous.then((first) =>
    first && !(ERROR_KEY in first) && !dropped(first, context)
      ? { ...first, aviso: BOOKED_ALREADY }
      : run(),
  );
  context.effects.booking = next;
  return next;
}

/**
 * H-121: approve mode; the retry of a refused reply drops its proposal (respond.ts `onAttempt`),
 * so the draft would go out without it. A dropped proposal is proposed again.
 */
const dropped = (first: object, { effects }: Pick<ToolContext, 'effects'>): boolean =>
  PROPOSAL_KEY in first && !effects.proposal;
