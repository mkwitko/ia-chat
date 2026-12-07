const MINUTES_PER_HOUR = 60;

export interface Window {
  start: string;
  end: string;
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function minutes(time: string): number | null {
  const match = TIME.exec(time);
  if (!match) return null;
  const [, hour, minute] = match;
  return Number(hour) * MINUTES_PER_HOUR + Number(minute);
}

/** Real HH:MM times, each window ends after it starts, and the windows of a day do not overlap. */
export function windowsAreValid(windows: readonly Window[]): boolean {
  const spans = windows.map((one) => [minutes(one.start), minutes(one.end)] as const);
  const sorted: [number, number][] = [];
  for (const [start, end] of spans) {
    if (start === null || end === null || start >= end) return false;
    sorted.push([start, end]);
  }
  sorted.sort((a, b) => a[0] - b[0]);
  return sorted.every((span, index) => index === 0 || (sorted[index - 1]?.[1] ?? 0) <= span[0]);
}
