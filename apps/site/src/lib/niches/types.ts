import type { DemoConversation } from '../../data/demo-conversations.ts';
import type { HardCase } from '../hard-cases.ts';

// A niche page is data: the shared layout (components/niche/NichePage.astro) draws every section.
// A new niche is one file in lib/niches/ and a page stub; nothing else changes.

export interface NicheService {
  name: string;
  detail: string;
  minutes: number;
  priceCents: number;
}

export interface NicheLimit {
  title: string;
  text: string;
}

export interface Niche {
  /** Public path, "/quiropraxia-e-acupuntura". */
  path: string;
  /** Short label for links ("Quiropraxia e acupuntura"). */
  label: string;
  /** What the link on the home says it is for. */
  blurb: string;
  eyebrow: string;
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** A real service, only with the owner's written authorization. */
  service?: NicheService;
  serviceNote?: string;
  cases: readonly HardCase[];
  casesNote: string;
  /** What the assistant does not do in this niche, and why. */
  limits: readonly NicheLimit[];
  conversations: readonly DemoConversation[];
  /** Honest label under the conversations heading (real lab transcripts versus made-up ones). */
  conversationsNote?: string;
  /** The longer SEO page of the same niche, linked from the page. */
  seoPath?: string;
}
