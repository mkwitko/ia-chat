import type { AgentProfile, AgentState } from '@app/ai';
import type { Plan } from '@app/db';
import type { ModelMessage } from 'ai';

/** What one agent turn knows (spec 04, "Contexto do prompt"), with or without a conversation. */
export interface AgentInput {
  tenantId: string;
  autonomy: string;
  plan: Plan;
  timezone: string;
  profile: AgentProfile;
  state: AgentState;
  history: ModelMessage[];
  /** H-302: `history` with when each message was written; what the model reads. The checks read
   * the plain one, so a sending time never counts as an agenda time. */
  datedHistory?: ModelMessage[];
  /** H-302: "29/12 13:00" for each "amanhã às 13h" our side wrote, counted from the day it did. */
  saidSlots?: string[];
  urgencyTerms: string[];
  forbiddenTerms: string[];
  personalNames: string[];
}
