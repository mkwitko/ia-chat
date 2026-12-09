import { DiagnosisKind, DiagnosisSeverity, type Finding } from '@app/db';
import { isSpike, severityOf, type Compared } from './rates.ts';
import { RATE_FLOOR, STUCK_CRITICAL, WINDOW_HOURS } from './thresholds.ts';
import type { Metrics } from './types.ts';

// H-175: turns the numbers of one tenant into findings. Pure: the same metrics always give the same
// findings, so a repeated run never invents a new one. Details are counts only (RN-38).

/** Every kind `detectFindings` can produce: the ones a health run may also resolve. */
export const HEALTH_KINDS: readonly DiagnosisKind[] = [
  DiagnosisKind.tool_errors,
  DiagnosisKind.handoff_spike,
  DiagnosisKind.send_failures,
  DiagnosisKind.calendar_errors,
  DiagnosisKind.slow_replies,
  DiagnosisKind.stuck_conversations,
];

const detailOf = ({ window, baseline }: Compared) => ({
  failed: window.bad,
  total: window.total,
  baselineFailed: baseline.bad,
  baselineTotal: baseline.total,
  windowHours: WINDOW_HOURS,
});

function rateFinding(
  kind: DiagnosisKind,
  { compared, floor, subject = '' }: { compared: Compared; floor: number; subject?: string },
): Finding[] {
  if (!isSpike(compared, floor)) return [];
  return [{ kind, subject, severity: severityOf(compared), detail: detailOf(compared) }];
}

export function detectFindings(metrics: Metrics): Finding[] {
  const tools = [...metrics.toolFailures].flatMap(([subject, compared]) =>
    rateFinding(DiagnosisKind.tool_errors, { compared, floor: RATE_FLOOR.toolFailures, subject }),
  );
  return [
    ...tools,
    ...rateFinding(DiagnosisKind.handoff_spike, {
      compared: metrics.handoffs,
      floor: RATE_FLOOR.handoffs,
    }),
    ...rateFinding(DiagnosisKind.send_failures, {
      compared: metrics.sendFailures,
      floor: RATE_FLOOR.sendFailures,
    }),
    ...rateFinding(DiagnosisKind.calendar_errors, {
      compared: metrics.calendar,
      floor: RATE_FLOOR.calendar,
    }),
    ...rateFinding(DiagnosisKind.slow_replies, {
      compared: metrics.slowReplies,
      floor: RATE_FLOOR.slowReplies,
    }),
    ...stuckFinding(metrics.stuck),
  ];
}

function stuckFinding({ count, oldestHours }: Metrics['stuck']): Finding[] {
  if (count === 0) return [];
  const severity = count >= STUCK_CRITICAL ? DiagnosisSeverity.critical : DiagnosisSeverity.warning;
  return [
    {
      kind: DiagnosisKind.stuck_conversations,
      subject: '',
      severity,
      detail: { count, oldestHours },
    },
  ];
}
