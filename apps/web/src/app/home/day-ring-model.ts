// Início's day ring (DESIGN.md, "Início"): the ring is the working day, from the first
// appointment to the end of the last one; a mark per appointment, the arc up to now, and the time
// of the next one in the middle ("Fim do dia" once all have started).

/** The last appointment's own hour closes the span. */
const SLOT_MS = 3_600_000;

export const DayPhase = { free: 'free', running: 'running', done: 'done' } as const;
export type DayPhase = (typeof DayPhase)[keyof typeof DayPhase];

export interface DayRing {
  phase: DayPhase;
  /** 0 to 1: how much of the span has gone by (the arc, and where the "now" tick sits). */
  progress: number;
  /** Each appointment's place on the ring, 0 to 1, and whether it has started. */
  marks: { at: number; past: boolean }[];
  /** ISO start of the next appointment; null when none is left. */
  next: string | null;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function dayRingOf(starts: readonly string[], now: number): DayRing {
  const sorted = [...starts].sort((a, b) => Date.parse(a) - Date.parse(b));
  const times = sorted.map((iso) => Date.parse(iso));
  const first = times[0];
  const last = times.at(-1);
  if (first === undefined || last === undefined)
    return { phase: DayPhase.free, progress: 0, marks: [], next: null };
  const span = last + SLOT_MS - first;
  const next = sorted.find((iso) => Date.parse(iso) > now) ?? null;
  return {
    phase: next === null ? DayPhase.done : DayPhase.running,
    progress: next === null ? 1 : clamp((now - first) / span),
    marks: times.map((time) => ({ at: (time - first) / span, past: time <= now })),
    next,
  };
}
