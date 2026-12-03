import { BellRing, CalendarCheck, MessageCircle } from 'lucide-react';
import * as m from 'motion/react-m';
import { AccountCopy as Copy } from './account-copy';

const POINTS = [
  { icon: MessageCircle, label: Copy.brandAnswer },
  { icon: CalendarCheck, label: Copy.brandSchedule },
  { icon: BellRing, label: Copy.brandRemind },
] as const;

const STAGGER = 0.08;

/** Desktop-only side panel of the signed-out screens: what the product does, in three lines. */
export function AuthBrandPanel() {
  return (
    <aside className="hidden flex-1 flex-col justify-center gap-8 rounded-3xl bg-jade-soft p-10 text-jade-ink lg:flex">
      <h2 className="max-w-sm text-2xl">{Copy.brandTitle}</h2>
      <ul className="grid gap-4">
        {POINTS.map(({ icon: Icon, label }, index) => (
          <m.li
            key={label}
            className="flex items-center gap-4 text-base font-semibold"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: STAGGER * (index + 1) }}
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-card">
              <Icon className="size-6" aria-hidden="true" />
            </span>
            {label}
          </m.li>
        ))}
      </ul>
    </aside>
  );
}
