import { Link } from 'react-router';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { dayOf, dayTitle } from '../agenda/agenda-dates';
import { needsYou } from '../inbox/conversations-screen';
import { useConversations } from '../inbox/inbox-api';
import { useCanSeeResults } from '../results/results-access';
import { DayRing } from './day-ring';
import { dayRingOf } from './day-ring-model';
import { firstName } from './greeting';
import type { HomeView } from './home-api';
import { HomeCopy } from './home-copy';

const Copy = HomeCopy.stats;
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

const TILE =
  'grid content-start gap-1 rounded-2xl bg-card p-4 shadow-card transition-colors md:p-5';
const NUMBER = 'text-[40px] leading-10 font-medium tracking-tight tabular-nums sm:text-3xl';
const QUIET = 'text-sm text-muted-foreground';
const LABEL = cn(QUIET, 'font-medium');
const HOVER = 'hover:bg-muted';

/** Início's numbers of the day: what waits for you, today's agenda (the ring) and the month. */
export function DayStats({ home }: Readonly<{ home: HomeView }>) {
  const waiting = useConversations().data?.filter(needsYou).length ?? 0;
  // From md the month has its own row (home-dashboard.tsx) for whoever sees Resultados.
  const monthAbove = useCanSeeResults();
  const now = Date.now();
  const total = home.today.length;
  const done = home.today.filter((item) => Date.parse(item.startsAt) < now).length;
  const ring = dayRingOf(
    home.today.map((item) => item.startsAt),
    now,
  );
  return (
    <section
      aria-label={Copy.label}
      className={cn(
        'grid grid-cols-2 gap-3 px-4 pb-8 md:px-0',
        monthAbove ? 'md:pb-6' : 'md:grid-cols-3',
      )}
    >
      <Link
        to={Route.conversations}
        className={cn(TILE, waiting > 0 ? 'bg-sun text-sun-ink' : HOVER)}
      >
        <span className="text-sm font-medium">{Copy.forYou}</span>
        <span className={NUMBER}>{waiting}</span>
        <span className="text-sm">{waiting > 0 ? Copy.forYouSome : Copy.forYouNone}</span>
      </Link>
      <Link to={Route.agenda} className={cn(TILE, HOVER)}>
        <span className={LABEL}>{Copy.today}</span>
        <span className="flex items-center justify-between gap-2">
          <span className={NUMBER}>{total}</span>
          <DayRing ring={ring} timezone={home.timezone} />
        </span>
        <span className={QUIET}>{Copy.todayDone(done, total)}</span>
      </Link>
      <MonthTile home={home} />
    </section>
  );
}

/** Same number as Resultados' "Conversas" (one noun, one number); opens Resultados. */
function MonthTile({ home }: Readonly<{ home: HomeView }>) {
  const canSeeResults = useCanSeeResults();
  const body = (
    <>
      <span className={LABEL}>{Copy.month}</span>
      <span className={NUMBER}>{home.month.conversations}</span>
      <span className={QUIET}>{Copy.monthBooked(home.month.booked)}</span>
    </>
  );
  const tile = cn(TILE, 'col-span-2 md:col-span-1', canSeeResults && 'md:hidden');
  if (!canSeeResults) return <div className={tile}>{body}</div>;
  return (
    <Link to={Route.results} className={cn(tile, HOVER)}>
      {body}
    </Link>
  );
}
