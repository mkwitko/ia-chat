import { AgendaToolName, ToolName } from '@app/agent';
import type { ToolSet } from 'ai';
import { AUTHORIZATION_WITHDRAWN, turnWithdrawn, type SignalContext } from './withdrawal.ts';

// JOR-01 (H-125): the closed list of the assistant's tools, by what they may do. A tool missing
// here fails `tool-policy.test.ts`, which also checks the rules on the database:
// - read: only reads, in a read-only transaction (`withTenantReadOnly`);
// - effect: writes only under the turn guard (control 'ai', same turn_version), else nothing;
// - proposal: the agenda actions; in approve mode (H-84) they only propose on the draft;
// - intent: marks what the turn applies under the send lock (the handoff, RF-35) or tells the
//   professional after it (an absence, H-301).

export const READ_TOOLS = [
  AgendaToolName.availability,
  AgendaToolName.list,
  ToolName.packages,
  ToolName.discounts,
] as const;

export const PROPOSAL_TOOLS = [
  AgendaToolName.book,
  AgendaToolName.reschedule,
  AgendaToolName.cancel,
  AgendaToolName.confirm,
  AgendaToolName.waitlist,
] as const;

/** Contact records, the unanswered question, the booking link and the payment link: guarded, not proposed. */
const RECORD_TOOLS = [
  ToolName.rename,
  ToolName.email,
  ToolName.preference,
  ToolName.preregistration,
  ToolName.unanswered,
  AgendaToolName.bookingLink,
  ToolName.paymentLink,
] as const;

export const EFFECT_TOOLS: readonly string[] = [...PROPOSAL_TOOLS, ...RECORD_TOOLS];

export const INTENT_TOOLS = [ToolName.handoff, ToolName.absence] as const;

/**
 * FID-03 (H-142): when this turn's messages withdrew the go-ahead, every effect tool refuses with
 * `autorizacao_retirada` and does nothing. The handoff stays, and so does the unanswered question,
 * which hands over too and only leaves the owner an inactive note.
 */
const HELD_ON_WITHDRAWAL = new Set(EFFECT_TOOLS.filter((name) => name !== ToolName.unanswered));

export function guardWithdrawal(context: SignalContext, tools: ToolSet): ToolSet {
  const guarded = Object.entries(tools).map(([name, one]): [string, ToolSet[string]] => {
    const { execute } = one;
    if (!execute || !HELD_ON_WITHDRAWAL.has(name)) return [name, one];
    return [
      name,
      {
        ...one,
        execute: async (input: unknown, options: Parameters<typeof execute>[1]) => {
          if (await turnWithdrawn(context)) return AUTHORIZATION_WITHDRAWN;
          const output: unknown = await execute(input, options);
          return output;
        },
      },
    ];
  });
  return Object.fromEntries(guarded);
}
