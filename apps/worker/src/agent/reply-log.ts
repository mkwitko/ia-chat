import type { EventLog } from './health-guard.ts';

// Names and counts only, never the text (CLAUDE.md: logs carry no message content).

const VALIDATION_ADVISORY = 'agent.validation_advisory';
export const CLAIMS_CHECKED = 'agent.claims';

export function logAdvisory(log: EventLog | undefined, violations: readonly string[]): void {
  if (violations.length) log?.({ violations }, VALIDATION_ADVISORY);
}

export function logClaims(log: EventLog | undefined, claims: Record<string, number>): void {
  if (Object.keys(claims).length) log?.({ claims }, CLAIMS_CHECKED);
}
