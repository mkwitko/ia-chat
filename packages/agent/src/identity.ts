import { Identity, openingWelcome, type AgentBusiness } from '@app/ai';
import { AgentCopy, type Persona } from './copy.ts';
import type { AgentInput } from './input.ts';

// Spec 04, "Identificação": the first answer of a conversation always introduces the assistant.

interface Introduced {
  profile: Persona & { business?: AgentBusiness | undefined };
  state: Pick<AgentInput['state'], 'firstMessage' | 'greeting'> &
    Partial<Pick<AgentInput['state'], 'appointments' | 'returning'>>;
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
  const welcome = firstWelcome(input);
  if (welcome && !copied(text, welcome)) return welcomed(text, welcome, input);
  const intro = AgentCopy.identification(input.profile, input.state.greeting);
  if (
    !input.state.firstMessage ||
    !intro ||
    (INTRO_MARKER[input.profile.identity]?.test(text) ?? true)
  )
    return text;
  return `${intro} ${text.replace(LEADING_GREETING, '')}`;
}

// The model's own copy of the welcome (it was told not to write it) is kept, not doubled.
const WELCOME_PROBE = 30;

/** H-94: the owner's welcome the code opens the first model reply with, or null. */
function firstWelcome({ profile, state }: Introduced): string | null {
  if (!state.firstMessage) return null;
  const ownVoice = profile.identity === Identity.professional;
  const booked = (state.appointments?.length ?? 0) > 0 || state.returning === true;
  return openingWelcome(profile.business, { ownVoice, booked });
}

function copied(text: string, welcome: string): boolean {
  return text.includes(welcome.replace(LEADING_GREETING, '').slice(0, WELCOME_PROBE));
}

/** Intro, welcome (one greeting between them) and then the model's answer. */
function welcomed(text: string, welcome: string, { profile, state }: Introduced): string {
  const intro = AgentCopy.identification(profile, state.greeting);
  const opening = intro ? `${intro} ${welcome.replace(LEADING_GREETING, '')}` : welcome;
  return `${opening}\n\n${text.replace(LEADING_GREETING, '')}`;
}

/** Fixed answers keep their message first (SAMU before anything) and introduce after. */
export function introducedAfter(text: string, input: Introduced): string {
  const intro = AgentCopy.identification(input.profile, input.state.greeting);
  if (!input.state.firstMessage || !intro) return text;
  return `${text} ${intro.replace(LEADING_GREETING, '')}`;
}
