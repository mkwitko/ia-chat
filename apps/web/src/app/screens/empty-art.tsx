import type { ReactNode } from 'react';
import { CARD, EXTRA_DRAWINGS, ExtraArt, LINE } from './empty-art-extra';

// Small line drawings for empty screens (owner, 02/12/2026): ink strokes on a soft jade ground,
// one sun accent. Colours come from the theme tokens, so they follow light and dark.

export const EmptyArt = {
  ...ExtraArt,
  home: 'home',
  conversations: 'conversations',
  agenda: 'agenda',
  customers: 'customers',
  usage: 'usage',
  /** H-77: the question library (an open book with a reply). */
  library: 'library',
  /** H-77: WhatsApp conversations going into the assistant (tone import). */
  importChat: 'importChat',
  services: 'services',
  packages: 'packages',
  /** H-81: the anamnesis (a clipboard with a checklist). */
  clipboard: 'clipboard',
  /** H-78: the owner's own material (a page behind a page, with a reply). */
  material: 'material',
} as const;
export type EmptyArt = (typeof EmptyArt)[keyof typeof EmptyArt];

const DRAWINGS: Record<EmptyArt, ReactNode> = {
  ...EXTRA_DRAWINGS,
  [EmptyArt.material]: (
    <>
      <rect x="22" y="18" width="46" height="60" rx="6" className={CARD} />
      <rect x="40" y="26" width="46" height="60" rx="6" className={CARD} />
      <path d="M50 42h26M50 52h26M50 62h16" className={LINE} />
      <path
        d="M76 58h26a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-4v7l-8-7H76a6 6 0 0 1-6-6V64a6 6 0 0 1 6-6z"
        className="fill-jade stroke-foreground"
      />
      <circle cx="100" cy="24" r="7" className="fill-sun" />
    </>
  ),
  [EmptyArt.home]: (
    <>
      <circle cx="88" cy="26" r="9" className="fill-sun" />
      <path d="M30 80V44l30-20 30 20v36" className={CARD} />
      <rect x="51" y="54" width="18" height="26" rx="2" className="fill-jade stroke-foreground" />
      <path d="M20 80h80" className={LINE} />
    </>
  ),
  [EmptyArt.conversations]: (
    <>
      <path
        d="M22 26h46a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H38l-10 9v-9h-6a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6z"
        className={CARD}
      />
      <path
        d="M58 46h40a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6h-4v8l-9-8H58a6 6 0 0 1-6-6V52a6 6 0 0 1 6-6z"
        className="fill-jade stroke-foreground"
      />
      <path d="M28 38h30M28 46h20" className={LINE} />
      <circle cx="104" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.agenda]: (
    <>
      <rect x="28" y="22" width="64" height="60" rx="8" className={CARD} />
      <path d="M28 38h64M44 16v12M76 16v12" className={LINE} />
      <rect x="40" y="48" width="12" height="10" rx="2" className="fill-jade" />
      <rect x="68" y="62" width="12" height="10" rx="2" className="fill-sun" />
    </>
  ),
  [EmptyArt.customers]: (
    <>
      <rect x="16" y="28" width="52" height="48" rx="8" className={CARD} />
      <rect
        x="52"
        y="20"
        width="52"
        height="48"
        rx="8"
        className="fill-jade-soft stroke-foreground"
      />
      <circle cx="78" cy="38" r="7" className="fill-jade stroke-foreground" />
      <path d="M66 58c3-7 21-7 24 0" className={LINE} />
      <path d="M26 54h22M26 62h14" className={LINE} />
    </>
  ),
  [EmptyArt.usage]: (
    <>
      <path d="M20 80h80" className={LINE} />
      <rect x="30" y="56" width="12" height="24" rx="3" className={CARD} />
      <rect x="54" y="40" width="12" height="40" rx="3" className="fill-jade stroke-foreground" />
      <rect x="78" y="26" width="12" height="54" rx="3" className={CARD} />
      <circle cx="96" cy="18" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.library]: (
    <>
      <path d="M60 34c-10-6-24-6-34-2v44c10-4 24-4 34 2z" className={CARD} />
      <path d="M60 34c10-6 24-6 34-2v44c-10-4-24-4-34 2z" className="fill-jade stroke-foreground" />
      <path d="M34 46h16M34 54h12M70 46h16" className={LINE} />
      <circle cx="98" cy="20" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.importChat]: (
    <>
      <path
        d="M18 24h36a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H32l-8 7v-7h-6a6 6 0 0 1-6-6V30a6 6 0 0 1 6-6z"
        className={CARD}
      />
      <path d="M24 34h24M24 42h16" className={LINE} />
      <path d="M64 50h14M72 44l6 6-6 6" className={LINE} />
      <rect x="84" y="38" width="22" height="34" rx="5" className="fill-jade stroke-foreground" />
      <circle cx="95" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.services]: (
    <>
      <path d="M34 30h34l26 26-28 28-32-32z" className={CARD} />
      <circle cx="48" cy="44" r="5" className="fill-jade stroke-foreground" />
      <path d="M60 62l12-12M64 70l10-10" className={LINE} />
      <circle cx="96" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.packages]: (
    <>
      <rect x="26" y="52" width="40" height="28" rx="5" className={CARD} />
      <rect x="58" y="52" width="40" height="28" rx="5" className={CARD} />
      <rect x="42" y="26" width="40" height="28" rx="5" className="fill-jade stroke-foreground" />
      <path d="M62 26v28M46 66h12M78 66h12" className={LINE} />
      <circle cx="100" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [EmptyArt.clipboard]: (
    <>
      <rect x="34" y="20" width="52" height="64" rx="6" className={CARD} />
      <rect x="48" y="14" width="24" height="12" rx="3" className="fill-jade stroke-foreground" />
      <path d="M44 42l4 4 7-8M44 58l4 4 7-8M62 42h14M62 58h14M44 74h32" className={LINE} />
      <circle cx="98" cy="24" r="6" className="fill-sun" />
    </>
  ),
};

/** A 120 × 96 drawing on a soft jade circle; decorative, so hidden from screen readers. */
export function EmptyArtDrawing({ art }: Readonly<{ art: EmptyArt }>) {
  return <ArtFrame>{DRAWINGS[art]}</ArtFrame>;
}

/** The frame every drawing sits in; `muted` greys it out (a feature outside the plan). */
export function ArtFrame({
  children,
  muted = false,
}: Readonly<{ children: ReactNode; muted?: boolean }>) {
  return (
    <svg
      viewBox="0 0 120 96"
      aria-hidden="true"
      className={`h-24 w-[7.5rem] [&_*]:[stroke-linecap:round] [&_*]:[stroke-linejoin:round] [&_*]:[stroke-width:2.5] ${muted ? 'opacity-50 grayscale' : ''}`}
    >
      <ellipse cx="60" cy="52" rx="56" ry="42" className="fill-jade-soft" />
      {children}
    </svg>
  );
}
