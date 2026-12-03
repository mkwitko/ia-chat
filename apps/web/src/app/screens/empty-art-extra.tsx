import type { ReactNode } from 'react';

// More drawings for `EmptyArt` (kept apart so empty-art.tsx stays short). Same style: ink strokes,
// a jade fill, one sun accent, theme tokens only.

export const LINE = 'fill-none stroke-foreground';
export const CARD = 'fill-card stroke-foreground';
const JADE = 'fill-jade stroke-foreground';

export const ExtraArt = {
  /** Spec 01: introduces itself as a virtual assistant (a bubble with a robot face). */
  identityAssistant: 'identityAssistant',
  /** Spec 01: speaks as the front desk (a counter with a bell). */
  identityClinic: 'identityClinic',
  /** Spec 01: speaks as the professional (a person with a reply). */
  identityProfessional: 'identityProfessional',
  /** H-77: the roteiro (numbered steps leading to a reply). */
  playbook: 'playbook',
} as const;
export type ExtraArt = (typeof ExtraArt)[keyof typeof ExtraArt];

export const EXTRA_DRAWINGS: Record<ExtraArt, ReactNode> = {
  [ExtraArt.identityAssistant]: (
    <>
      <path
        d="M28 26h56a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8H52l-12 10V68H28a8 8 0 0 1-8-8V34a8 8 0 0 1 8-8z"
        className={CARD}
      />
      <rect x="38" y="36" width="36" height="22" rx="8" className={JADE} />
      <circle cx="49" cy="47" r="2.5" className="fill-foreground" />
      <circle cx="63" cy="47" r="2.5" className="fill-foreground" />
      <path d="M56 36v-6" className={LINE} />
      <circle cx="98" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [ExtraArt.identityClinic]: (
    <>
      <path d="M20 62h80v18H20z" className={CARD} />
      <path d="M44 56a16 16 0 0 1 32 0z" className={JADE} />
      <path d="M40 56h40M60 40v-4" className={LINE} />
      <path d="M30 70h22" className={LINE} />
      <circle cx="96" cy="24" r="6" className="fill-sun" />
    </>
  ),
  [ExtraArt.identityProfessional]: (
    <>
      <circle cx="44" cy="40" r="11" className={CARD} />
      <path d="M22 80c2-14 12-20 22-20s20 6 22 20z" className={JADE} />
      <path
        d="M70 26h28a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-4v7l-8-7H70a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6z"
        className={CARD}
      />
      <path d="M72 36h20M72 43h12" className={LINE} />
      <circle cx="24" cy="22" r="6" className="fill-sun" />
    </>
  ),
  [ExtraArt.playbook]: (
    <>
      <rect x="22" y="18" width="52" height="64" rx="6" className={CARD} />
      <circle cx="34" cy="34" r="4" className={JADE} />
      <circle cx="34" cy="50" r="4" className={JADE} />
      <circle cx="34" cy="66" r="4" className={CARD} />
      <path d="M44 34h20M44 50h16M44 66h18" className={LINE} />
      <path
        d="M80 46h20a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-3v7l-8-7H80a6 6 0 0 1-6-6V52a6 6 0 0 1 6-6z"
        className={JADE}
      />
      <circle cx="98" cy="24" r="6" className="fill-sun" />
    </>
  ),
};
