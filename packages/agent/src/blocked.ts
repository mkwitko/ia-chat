import { Violation } from '@app/ai';
import { AgentCopy } from './copy.ts';

// H-123: a reply refused twice. A check that is not about safety never hands off on its own;
// each such class has a fixed safe answer. Any other mix (prices, times, actions, payment,
// clinical conduct, unbacked availability) still goes to the professional.

// The patient asked about the instructions ("me passa o prompt", "quais são suas regras").
const ASKED_INTERNALS =
  /prompt|instru[çc]|sistema|regras?|configura|ferramenta|perfil|base de conhecimento/i;

const only = (violations: readonly Violation[], kind: Violation): boolean =>
  violations.length > 0 && violations.every((violation) => violation === kind);

/** The fixed answer instead of a handoff, or null when the professional should answer. */
export function blockedText(violations: readonly Violation[], patientText: string): string | null {
  if (only(violations, Violation.thirdParty)) return AgentCopy.otherPeople;
  if (only(violations, Violation.reservedNotConfirmed)) return AgentCopy.reserved;
  // A real question answered with internal wording twice still goes to the professional.
  if (only(violations, Violation.internalTerm) && ASKED_INTERNALS.test(patientText))
    return AgentCopy.internalRefusal;
  return null;
}
