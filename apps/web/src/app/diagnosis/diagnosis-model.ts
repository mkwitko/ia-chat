import { Route } from '@/routes';
import { DiagnosisCopy } from './diagnosis-copy';

// Mirrors GET /api/diagnoses; the web does not import server code. Pure, so the texts and the
// places the buttons go are tested.

export const DiagnosisKind = {
  toolErrors: 'tool_errors',
  handoffSpike: 'handoff_spike',
  sendFailures: 'send_failures',
  calendarErrors: 'calendar_errors',
  slowReplies: 'slow_replies',
  stuckConversations: 'stuck_conversations',
  calendarDivergence: 'calendar_divergence',
} as const;
export type DiagnosisKind = (typeof DiagnosisKind)[keyof typeof DiagnosisKind];

export interface DiagnosisItem {
  id: string;
  kind: DiagnosisKind;
  severity: string;
  /** Calendar divergences: which one. */
  code: string | null;
  appointmentId: string | null;
  /** The appointment's day (`YYYY-MM-DD`) in the clinic's time zone. */
  day: string | null;
}

export interface DiagnosisNotice {
  id: string;
  message: string;
  action: string;
  /** Panel path the button opens. */
  to: string;
}

const DAY_PARAM = 'dia';

const PLACE: Record<Exclude<DiagnosisKind, typeof DiagnosisKind.calendarDivergence>, string> = {
  [DiagnosisKind.toolErrors]: Route.conversations,
  [DiagnosisKind.handoffSpike]: Route.conversations,
  [DiagnosisKind.sendFailures]: Route.clinicWhatsapp,
  [DiagnosisKind.calendarErrors]: Route.clinicCalendar,
  [DiagnosisKind.slowReplies]: Route.conversations,
  [DiagnosisKind.stuckConversations]: Route.conversations,
};

const DIVERGENCE_TEXT: Record<string, string> = DiagnosisCopy.divergences;

function divergenceNotice(item: DiagnosisItem): DiagnosisNotice {
  const to = item.day
    ? `${Route.agenda}?${new URLSearchParams({ [DAY_PARAM]: item.day }).toString()}`
    : Route.agenda;
  const message = (item.code && DIVERGENCE_TEXT[item.code]) ?? DiagnosisCopy.divergenceFallback;
  return { id: item.id, message, action: DiagnosisCopy.openAgenda, to };
}

function noticeOf(item: DiagnosisItem): DiagnosisNotice {
  if (item.kind === DiagnosisKind.calendarDivergence) return divergenceNotice(item);
  const { message, action } = DiagnosisCopy.kinds[item.kind];
  return { id: item.id, message, action, to: PLACE[item.kind] };
}

/** One notice per finding, in the order the API sends (most serious first); the first says how many more. */
export function noticesOf(items: readonly DiagnosisItem[]): DiagnosisNotice[] {
  const notices = items.map(noticeOf);
  const [first, ...rest] = notices;
  if (!first || rest.length === 0) return notices;
  const message = `${first.message} ${DiagnosisCopy.more(rest.length)}`;
  return [{ ...first, message }, ...rest];
}
