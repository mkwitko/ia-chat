import type { ToneAnswers } from '../tone/tone.ts';
import type { Window } from './windows.ts';

/** What the owner's account holds now, read through the same GET routes the screens use. */
export interface ConfigState {
  /** Today on the clinic's wall clock, AAAA-MM-DD. */
  today: string;
  services: {
    id: string;
    name: string;
    durationMinutes: number;
    priceCents: number;
    visibleToPatient: boolean;
  }[];
  /** The first professional's weekly windows (the panel's default agenda). */
  rules: ({ weekday: number } & Window)[];
  knowledge: { id: string; question: string; answer: string | null }[];
  profile: { name: string; cancelNoticeMinutes: number; businessProfile: unknown };
  /** H-274: offers first the times beside the visits already booked. */
  nearVisits: boolean;
  /** The main place; null when none is registered. */
  place: { address: string | null; arrivalInstructions: string | null } | null;
  tone: { professionalName: string; answers: ToneAnswers; examples: string[] };
}
