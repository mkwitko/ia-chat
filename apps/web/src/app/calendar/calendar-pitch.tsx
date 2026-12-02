import type { ReactNode } from 'react';
import { CalendarCheck, CalendarClock, ShieldCheck, type LucideIcon } from 'lucide-react';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { CalendarCopy } from './calendar-copy';

const Copy = CalendarCopy.pitch;

const BENEFITS: readonly { icon: LucideIcon; title: string; body: string }[] = [
  { icon: CalendarClock, ...Copy.free },
  { icon: CalendarCheck, ...Copy.booked },
  { icon: ShieldCheck, ...Copy.safe },
];

/**
 * Not connected yet (owner, 02/12/2026: "muito espaço vazio"): a full-width card, centred, with a
 * drawing, what changes once connected in three short points, and the button.
 */
export function CalendarPitch({ action }: Readonly<{ action: ReactNode }>) {
  return (
    <div className="grid justify-items-center gap-8 rounded-2xl bg-card px-6 py-10 text-center shadow-card md:px-10 md:py-14">
      <div className="grid max-w-md justify-items-center gap-3">
        <EmptyArtDrawing art={EmptyArt.agenda} />
        <h2 className="pt-2 text-xl">{Copy.title}</h2>
        <p className="text-pretty text-muted-foreground">{Copy.body}</p>
        <div className="pt-3">{action}</div>
      </div>
      <ul className="grid w-full max-w-4xl gap-4 text-left md:grid-cols-3">
        {BENEFITS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="grid content-start gap-2 rounded-2xl bg-muted/60 p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-jade-soft text-jade-ink">
              <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="font-semibold">{title}</span>
            <span className="text-sm text-pretty text-muted-foreground">{body}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
