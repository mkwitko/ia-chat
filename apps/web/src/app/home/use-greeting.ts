import { authClient } from '@/lib/auth-client';
import { dayOf, dayTitle } from '../agenda/agenda-dates';
import { firstName } from './greeting';
import { HomeCopy } from './home-copy';

const NOON = 12;
const EVENING = 18;
const HOUR_LOCALE = 'en-US';
const HOUR_FORMAT = { hour: 'numeric', hourCycle: 'h23' } as const;

/** "Bom dia, Ana", by the hour in the tenant's zone (RN-58), and today's date under it. */
export function useGreeting(timezone: string | undefined) {
  const name = firstName(authClient.useSession().data?.user.name);
  const now = new Date();
  const hour = Number(now.toLocaleString(HOUR_LOCALE, { ...HOUR_FORMAT, timeZone: timezone }));
  const { morning, afternoon, evening } = HomeCopy.greeting;
  const afterNoon = hour < EVENING ? afternoon : evening;
  const hello = hour < NOON ? morning : afterNoon;
  // The device's zone until the clinic's arrives: the date line is there from the first paint.
  const zone = timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayTitle(dayOf(now.toISOString(), zone));
  return { title: HomeCopy.greet(hello, name), today };
}
