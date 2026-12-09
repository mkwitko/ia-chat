import { AgendaToolName, ToolName } from '@app/agent';

// JOR-01 (H-125): the closed list of the assistant's tools, by what they may do. A tool missing
// here fails `tool-policy.test.ts`, which also checks the rules on the database:
// - read: only reads, in a read-only transaction (`withTenantReadOnly`);
// - effect: writes only under the turn guard (control 'ai', same turn_version), else nothing;
// - proposal: the agenda actions; in approve mode (H-84) they only propose on the draft;
// - intent: marks what the turn applies under the send lock (the handoff, RF-35).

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

/** Contact records, the unanswered question, the Pix and the booking link: guarded, not proposed. */
const RECORD_TOOLS = [
  ToolName.rename,
  ToolName.email,
  ToolName.preference,
  ToolName.preregistration,
  ToolName.unanswered,
  ToolName.pixCharge,
  AgendaToolName.bookingLink,
] as const;

export const EFFECT_TOOLS: readonly string[] = [...PROPOSAL_TOOLS, ...RECORD_TOOLS];

export const INTENT_TOOLS = [ToolName.handoff] as const;
