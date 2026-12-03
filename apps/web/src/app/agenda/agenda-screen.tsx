import * as m from 'motion/react-m';
import { useEffect, useState, type ComponentProps } from 'react';
import { AgendaSkeleton } from '@/components/ui/skeleton';
import { CalendarPlus } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { HelpArticle } from '../screens/screen-help';
import { NavCopy } from '@/copy';
import { useMedia, WIDE_QUERY } from '@/lib/use-media';
import { LoadError } from '../inbox/query-states';
import { Screen } from '../screens/screen';
import { PendingDepositsLink } from '../deposits/pending-deposits-link';
import { AgendaBody } from './agenda-body';
import { AgendaCopy as Copy } from './agenda-copy';
import { useAgenda, type AgendaView } from './agenda-api';
import { AgendaToolbar, HoursLink, DAY_PARAM, VIEW_PARAM, View, WEEK_DAYS } from './agenda-toolbar';
import { BookingForm, BookingKind, type BookingTarget } from './booking-form';
import { PROFESSIONAL_PARAM } from './professional-api';
import { ProfessionalFilter } from './professional-controls';
import { PhoneWeek } from './week-strip';
import { useWithBusy } from './google-busy';

const NEW_PARAM = 'novo';
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day and view in the URL (`?dia=2027-01-04&visao=semana`), so a push link opens the right day. */
function useAgendaParams() {
  const [params, setParams] = useSearchParams();
  const requested = params.get(DAY_PARAM) ?? '';
  // The computer opens on the week (more than one day in view); the phone on the day.
  const wide = useMedia(WIDE_QUERY);
  const asked = params.get(VIEW_PARAM);
  const valid = asked === View.week || asked === View.day ? asked : View.week;
  // Phone: the week strip on top of one day, so the toolbar steps a week at a time.
  const view = wide ? valid : View.week;
  return {
    wide,
    view,
    requested,
    professionalId: params.get(PROFESSIONAL_PARAM) ?? '',
    days: view === View.week ? WEEK_DAYS : 1,
    change: (next: Record<string, string>) => {
      setParams({ ...Object.fromEntries(params), ...next }, { replace: true });
    },
    /** A block or a day header of the week grid: that day, as a list. */
    openDay: (day: string) => {
      setParams({ ...Object.fromEntries(params), [DAY_PARAM]: day, [VIEW_PARAM]: View.day });
    },
  };
}

/** The open booking form; `?novo=1` (Início's shortcut) opens it straight away. */
function useBooking(day: string, professionalId: string) {
  const [params, setParams] = useSearchParams();
  const asked = params.has(NEW_PARAM);
  const state = useState<BookingTarget | null>(null);
  const [, setBooking] = state;
  useEffect(() => {
    if (!asked) return;
    setBooking({ kind: BookingKind.new, day, professionalId });
    setParams(
      (current) => {
        current.delete(NEW_PARAM);
        return current;
      },
      { replace: true },
    );
  }, [asked, day, professionalId, setBooking, setParams]);
  return state;
}

/** Spec 10, "Agenda": the week strip and one day on the phone, the week as a grid of hours on the computer. */
// The week grid wants every column it can get: tighter side margins than other screens.
const FRAME = {
  title: NavCopy.agenda,
  help: HelpArticle.agenda,
  className: 'md:px-4 md:pt-5 xl:px-6',
} as const;

export function AgendaScreen() {
  const { wide, view, requested, days, change, openDay, professionalId } = useAgendaParams();
  const agenda = useAgenda(ISO_DAY.test(requested) ? requested : undefined, days);
  const day = agenda.data?.from ?? requested;
  const [booking, setBooking] = useBooking(day, professionalId);
  const team = agenda.data?.professionals ?? [];
  const shown = onlyOf(useWithBusy(agenda.data, days), professionalId);
  const names = team.length > 1 && !professionalId ? namesOf(team) : undefined;
  const newBooking = (
    <NewBookingButton
      onClick={() => {
        setBooking({ kind: BookingKind.new, day, professionalId });
      }}
    />
  );
  return (
    <Screen {...FRAME} hint={Copy.hint} action={newBooking}>
      <PendingDepositsLink />
      <AgendaToolbar day={day} view={view} onChange={change} />
      {team.length > 1 && <TeamFilter team={team} value={professionalId} onChange={change} />}
      {booking && agenda.data && (
        <BookingForm
          target={booking}
          timezone={agenda.data.timezone}
          onClose={() => {
            setBooking(null);
          }}
        />
      )}
      {agenda.isPending && <AgendaSkeleton />}
      {agenda.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void agenda.refetch()} />
      )}
      {shown && (
        <ViewBody {...{ wide, days, names }} agenda={shown} onNew={setBooking} onDay={openDay} />
      )}
      <HoursLink />
    </Screen>
  );
}

/** The computer shows the days side by side; the phone, the week strip over one day. */
function ViewBody({
  wide,
  ...body
}: Readonly<{ wide: boolean } & ComponentProps<typeof AgendaBody>>) {
  // Keyed by the range: switching day or week fades the new one in instead of snapping.
  const key = `${body.agenda.from}-${String(body.days)}`;
  return (
    <m.div key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {wide ? (
        <AgendaBody {...body} />
      ) : (
        <PhoneWeek agenda={body.agenda} onNew={body.onNew} names={body.names} />
      )}
    </m.div>
  );
}

/** The screen's one primary action, next to the title. */
function NewBookingButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <Button onClick={onClick}>
      <CalendarPlus aria-hidden="true" />
      {Copy.newBooking}
    </Button>
  );
}

/** One professional's appointments and time offs; '' keeps everyone's. */
function onlyOf(agenda: AgendaView | undefined, professionalId: string) {
  if (!agenda || !professionalId) return agenda;
  const mine = (item: { professionalId: string }) => item.professionalId === professionalId;
  return {
    ...agenda,
    appointments: agenda.appointments.filter(mine),
    timeOffs: agenda.timeOffs.filter(mine),
    googleBusy: agenda.googleBusy?.filter(mine),
  };
}

const namesOf = (team: AgendaView['professionals']) =>
  new Map(team.map((one) => [one.id, one.name]));

interface TeamFilterProps {
  team: AgendaView['professionals'];
  value: string;
  onChange: (next: Record<string, string>) => void;
}

/** Clínica: everyone's agenda or one professional's (spec 10, "Agenda"). */
function TeamFilter({ team, value, onChange }: Readonly<TeamFilterProps>) {
  return (
    <div className="py-3 md:-mt-2 md:mb-6 md:py-0">
      <ProfessionalFilter
        professionals={team}
        value={value}
        withAll
        onChange={(id) => {
          onChange({ [PROFESSIONAL_PARAM]: id });
        }}
      />
    </div>
  );
}
