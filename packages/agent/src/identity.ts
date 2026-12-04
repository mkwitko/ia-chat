import { Identity } from '@app/ai';
import { AgentCopy, type Persona } from './copy.ts';
import type { AgentInput } from './input.ts';

// Spec 04, "Identificação": the first answer of a conversation always introduces the assistant.

interface Introduced {
  profile: Persona;
  state: Pick<AgentInput['state'], 'firstMessage'>;
}

// The model already introduced itself when the answer holds the mode's key words. Clinic:
// "consultório de", "do consultório do Dr." and "da Dra." all count (lab batch, 04/12/2026).
const INTRO_MARKER: Readonly<Record<Identity, RegExp | null>> = {
  [Identity.assistant]: /assistente virtual/i,
  [Identity.clinic]: /consultório d[aeo]s?\s/i,
  [Identity.professional]: null,
};
// The intro already greets: drop the model's own "Oi!" or "Olá," at the start.
const LEADING_GREETING = /^(?:oi|olá|ola|bom dia|boa tarde|boa noite)[!,.]?\s*/i;

export function identified(text: string, input: Introduced): string {
  const intro = AgentCopy.identification(input.profile);
  if (
    !input.state.firstMessage ||
    !intro ||
    (INTRO_MARKER[input.profile.identity]?.test(text) ?? true)
  )
    return text;
  return `${intro} ${text.replace(LEADING_GREETING, '')}`;
}

/** Fixed answers keep their message first (SAMU before anything) and introduce after. */
export function introducedAfter(text: string, input: Introduced): string {
  const intro = AgentCopy.identification(input.profile);
  if (!input.state.firstMessage || !intro) return text;
  return `${text} ${intro.replace(LEADING_GREETING, '')}`;
}
