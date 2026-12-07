// Spec 10, "Simulador": a per-tenant cap on simulated turns, so the screen cannot run up the
// AI bill. ponytail: in-memory sliding window (one API process); move it to the database if
// the API ever runs on several instances.

export const SIMULATOR_TURNS_PER_HOUR = 30;
/** H-113: on top of the hourly cap, so a tenant cannot spend the whole AI bill in a day. */
export const SIMULATOR_TURNS_PER_DAY = 100;
const HOUR_MS = 3_600_000;
const HOURS_PER_DAY = 24;
const DAY_MS = HOURS_PER_DAY * HOUR_MS;

export interface TurnLimiter {
  /** true and counted, or false when the key (tenant, address) is over its limit. */
  take(key: string): boolean;
}

export function createTurnLimiter(
  now: () => number = Date.now,
  perHour = SIMULATOR_TURNS_PER_HOUR,
  perDay = Infinity,
): TurnLimiter {
  const taken = new Map<string, number[]>();
  return {
    take(key) {
      const hourAgo = now() - HOUR_MS;
      const day = (taken.get(key) ?? []).filter((at) => at > now() - DAY_MS);
      const recent = day.filter((at) => at > hourAgo);
      if (recent.length >= perHour || day.length >= perDay) {
        taken.set(key, day);
        return false;
      }
      taken.set(key, [...day, now()]);
      return true;
    },
  };
}
