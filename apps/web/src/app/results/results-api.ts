import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Origin, Stage } from '../customers/customers-types';
import type { RecoveredWeek } from './recovered';

// Mirrors GET /api/results; the web does not import server code.

export const Period = {
  month: 'month',
  lastMonth: 'last_month',
  last90Days: 'last_90_days',
} as const;
export type Period = (typeof Period)[keyof typeof Period];

export interface ResultsView {
  period: Period;
  range: { start: string; end: string };
  timezone: string;
  minSample: number;
  dataSince: string | null;
  conversations: number;
  newContacts: number;
  byOrigin: { origin: Origin; count: number }[];
  /** H-110: the new contacts' own answer to "como conheceu"; only those who answered. */
  byHeardFrom: { heardFrom: string; count: number }[];
  referrals: number;
  firstResponse: { sample: number; medianSeconds: number | null };
  escalation: { handedOff: number; total: number };
  appointments: { booked: number; rescheduled: number; cancelled: number };
  attendance: { attended: number; noShow: number; unmarked: number };
  recovered: number;
  repeatBookings: number;
  /** Clínica: per professional, oldest first; empty with a single professional. */
  byProfessional: { id: string; name: string; booked: number; attended: number; noShow: number }[];
  /** Null below Pro (H-56: the recovered-money report is a Pro feature). */
  recoveredMoney: {
    count: number;
    valueCents: number;
    afterHours: number;
    /** VEN-02: monthly fee; null for a courtesy account and for periods other than the month. */
    feeCents: number | null;
    weeks: RecoveredWeek[];
  } | null;
  /** VEN-03 (H-161): value from the waitlist and from messages, apart from the above; Pro too. */
  attribution: {
    waitlist: { count: number; valueCents: number };
    returned: { count: number; valueCents: number };
  } | null;
  /** Spec 11 metrics 2, 4, 7, 11 and 15 (H-62). */
  waiting: { count: number; afterHours: number };
  resolvedByAssistant: { part: number; total: number };
  leadConversion: { part: number; total: number };
  aiCostCents: number;
  byStage: { stage: Stage; count: number; medianDays: number | null }[];
}

export const useResults = (period: Period) =>
  useQuery({
    queryKey: ['results', period],
    placeholderData: keepPreviousData,
    queryFn: () => api<ResultsView>(`/api/results?${new URLSearchParams({ period })}`),
  });
