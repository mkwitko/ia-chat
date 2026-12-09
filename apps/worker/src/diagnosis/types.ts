import type { Compared } from './rates.ts';

/** What one tenant's last 24 hours looked like, next to its own previous week. Counts only. */
export interface Metrics {
  /** Failed calls by tool name. */
  toolFailures: ReadonlyMap<string, Compared>;
  /** Calendar-dependent tools that answered "calendar unavailable". */
  calendar: Compared;
  /** Replies that ended in a handoff to the professional. */
  handoffs: Compared;
  /** Outbound messages the channel refused. */
  sendFailures: Compared;
  /** Replies that took longer than SLOW_REPLY_MS. */
  slowReplies: Compared;
  /** Conversations with a patient message unanswered for STUCK_HOURS while the assistant is in charge. */
  stuck: { count: number; oldestHours: number };
}
