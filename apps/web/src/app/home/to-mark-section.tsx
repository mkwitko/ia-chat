import { Button } from '@/components/ui/button';
import { RevealItem } from '@/components/ui/reveal';
import { confirmThen } from '@/components/ui/confirm-dialog';
import { dayOf, shortDay, timeLabel } from '../agenda/agenda-dates';
import { AttendanceButtons } from '../customers/attendance-buttons';
import { useAttendance } from '../customers/customers-api';
import { Outcome } from '../customers/customers-types';
import { Folded } from '../screens/folded';
import { CardList } from '../screens/section';
import type { HomeAppointment, HomeView } from './home-api';
import { HomeCopy as Copy } from './home-copy';

/** Past appointments without "Compareceu/Faltou" (the first one already sits in the next-action card). */
export function ToMarkSection({
  home,
  skipId,
}: Readonly<{ home: HomeView; skipId?: string | undefined }>) {
  const items = home.attention.toMark.filter((item) => item.id !== skipId);
  if (items.length === 0) return null;
  return (
    <Folded title={Copy.toMarkHeading} count={items.length}>
      <CardList>
        {items.map((item, index) => (
          <ToMarkRow key={item.id} item={item} timezone={home.timezone} index={index} />
        ))}
        {items.length > 1 && <MarkAll items={items} />}
      </CardList>
    </Folded>
  );
}

/** Name and time on their own lines, never cut; the buttons on a row of their own. */
function ToMarkRow({
  item,
  timezone,
  index,
}: Readonly<{ item: HomeAppointment; timezone: string; index: number }>) {
  return (
    <RevealItem index={index} className="grid gap-2 px-4 py-3">
      <span className="grid">
        <span className="font-semibold text-pretty">{item.patientName ?? Copy.noPatient}</span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {shortDay(dayOf(item.startsAt, timezone))} {timeLabel(item.startsAt, timezone)} ·{' '}
          {item.serviceName}
        </span>
      </span>
      <AttendanceButtons
        appointmentId={item.id}
        className="[&>button]:flex-1 sm:[&>button]:flex-none"
      />
    </RevealItem>
  );
}

/** Batch mark: everyone came. Asks first: a mark cannot be undone from here, only corrected in each record. */
export function MarkAll({ items }: Readonly<{ items: { id: string }[] }>) {
  const attendance = useAttendance();
  return (
    <li className="px-4 py-3">
      <Button
        variant="outline"
        pending={attendance.isPending}
        className="w-full sm:w-auto"
        onClick={() => {
          confirmThen(
            {
              title: Copy.allCameTitle(items.length),
              body: Copy.allCameBody,
              confirm: Copy.allCame,
            },
            () => {
              for (const { id } of items) attendance.mutate({ id, outcome: Outcome.attended });
            },
          );
        }}
      >
        {Copy.allCame}
      </Button>
    </li>
  );
}
