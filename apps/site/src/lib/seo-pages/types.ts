export const PageGroup = { para: 'para', problemas: 'problemas' } as const;
export type PageGroup = (typeof PageGroup)[keyof typeof PageGroup];

export interface PageSection {
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

/** A public landing page for one specialty or one problem, written for the professional. */
export interface SeoPage {
  group: PageGroup;
  slug: string;
  /** Short name used in the page title, the sitemap and llms.txt. */
  title: string;
  description: string;
  h1: string;
  lede: string;
  sections: readonly PageSection[];
  /** Optional pointer to the product page that covers the same audience with another intent. */
  next?: { href: string; label: string };
}
