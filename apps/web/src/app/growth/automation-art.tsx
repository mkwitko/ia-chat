import type { ReactNode } from 'react';
import { ArtFrame } from '../screens/empty-art';
import { CARD, LINE } from '../screens/empty-art-extra';
import { Automation } from './automation-model';

// One drawing per automatic message, in the empty-screen style: ink strokes, jade, one sun.

const JADE = 'fill-jade stroke-foreground';
const SUN = 'fill-sun';

const CALENDAR = (
  <>
    <rect x="30" y="24" width="60" height="56" rx="8" className={CARD} />
    <path d="M30 38h60M46 18v12M74 18v12" className={LINE} />
  </>
);

const STAR = (
  <>
    <path d="M60 18l11 22 24 3-17 17 4 24-22-12-22 12 4-24-17-17 24-3z" className={JADE} />
    <path d="M52 52h16" className={LINE} />
    <circle cx="102" cy="22" r="6" className={SUN} />
  </>
);

const DRAWINGS: Record<Automation, ReactNode> = {
  [Automation.confirmation]: (
    <>
      {CALENDAR}
      <circle cx="60" cy="59" r="12" className={JADE} />
      <path d="M54 59l4 4 8-8" className={LINE} />
      <circle cx="100" cy="22" r="6" className={SUN} />
    </>
  ),
  [Automation.anamnesis]: (
    <>
      <rect x="34" y="18" width="52" height="66" rx="8" className={CARD} />
      <path d="M44 34h32M44 46h32M44 58h20" className={LINE} />
      <circle cx="80" cy="72" r="11" className={JADE} />
      <path d="M75 72l4 4 7-8" className={LINE} />
      <circle cx="102" cy="22" r="6" className={SUN} />
    </>
  ),
  [Automation.reminders]: (
    <>
      <path d="M42 70V50a18 18 0 0 1 36 0v20l6 6H36z" className={CARD} />
      <path d="M54 82a6 6 0 0 0 12 0" className={LINE} />
      <circle cx="80" cy="34" r="9" className={JADE} />
      <circle cx="100" cy="20" r="6" className={SUN} />
    </>
  ),
  [Automation.returnAlert]: (
    <>
      {CALENDAR}
      <path d="M72 62a12 12 0 1 1-4-9M70 46v8h-8" className={LINE} />
      <circle cx="100" cy="22" r="6" className={SUN} />
    </>
  ),
  [Automation.followUp]: (
    <>
      <path
        d="M24 26h50a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H44l-12 10V64h-8a8 8 0 0 1-8-8V34a8 8 0 0 1 8-8z"
        className={CARD}
      />
      <path d="M36 40h30M36 50h20" className={LINE} />
      <path d="M96 56a16 16 0 1 1-6-12" className={LINE} />
      <path d="M92 38v8h-8" className={LINE} />
      <circle cx="100" cy="20" r="6" className={SUN} />
    </>
  ),
  [Automation.noShow]: (
    <>
      {CALENDAR}
      <rect x="48" y="48" width="24" height="22" rx="4" className={JADE} />
      <path d="M55 54l10 10M65 54l-10 10" className={LINE} />
      <circle cx="100" cy="22" r="6" className={SUN} />
    </>
  ),
  [Automation.review]: STAR,
  [Automation.satisfaction]: STAR,
  [Automation.waitlist]: (
    <>
      <rect x="28" y="20" width="64" height="62" rx="8" className={CARD} />
      <circle cx="42" cy="36" r="5" className={JADE} />
      <circle cx="42" cy="52" r="5" className={CARD} />
      <circle cx="42" cy="68" r="5" className={CARD} />
      <path d="M54 36h26M54 52h20M54 68h22" className={LINE} />
      <circle cx="102" cy="20" r="6" className={SUN} />
    </>
  ),
  [Automation.reactivation]: (
    <>
      <rect x="24" y="32" width="60" height="44" rx="6" className={CARD} />
      <path d="M24 38l30 20 30-20" className={LINE} />
      <circle cx="88" cy="34" r="12" className={JADE} />
      <path d="M88 28v12M82 34h12" className={LINE} />
      <circle cx="104" cy="66" r="6" className={SUN} />
    </>
  ),
};

export function AutomationArt({ art, muted }: Readonly<{ art: Automation; muted: boolean }>) {
  return <ArtFrame muted={muted}>{DRAWINGS[art]}</ArtFrame>;
}
