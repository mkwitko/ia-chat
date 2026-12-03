import { useSyncExternalStore } from 'react';
import { Route } from '@/routes';
import { Page, PAGES } from './wizard-model';

/**
 * The setup as a tour over the real screens (owner, 02/12/2026: "não precisamos de uma tela de
 * /configuracao e sim ir guiando o usuário nas telas que ele já teria normalmente"). Each step
 * opens the page where that thing lives for good; the guide bar walks the owner through them.
 */
export const PAGE_ROUTE: Readonly<Record<Page, string>> = {
  [Page.area]: Route.clinicArea,
  [Page.find]: Route.clinicFind,
  // Conta: where the CPF/CNPJ lives with the subscription; the field itself sits in the bar.
  [Page.document]: Route.account,
  [Page.whatsapp]: Route.clinicWhatsapp,
  [Page.services]: Route.clinicServices,
  [Page.hours]: Route.clinicHours,
  [Page.simulator]: Route.simulator,
  [Page.features]: Route.accountFeatures,
  [Page.activation]: Route.assistant,
  [Page.liveTest]: Route.conversations,
};

export const nextPage = (page: Page): Page | null => PAGES[PAGES.indexOf(page) + 1] ?? null;
export const previousPage = (page: Page): Page | null => PAGES[PAGES.indexOf(page) - 1] ?? null;

// Per-viewer convenience only (spec: the server's progress is the truth): which step the bar shows
// and whether the owner folded it away. Blocked storage just restarts from the server's step.
const PAGE_KEY = 'ca-guide-page';
const HIDDEN_KEY = 'ca-guide-hidden';
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the bar falls back to the server's step.
  }
  for (const listener of listeners) listener();
}

const isPage = (value: string | null): value is Page => PAGES.some((page) => page === value);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const guideStore = {
  page: (): Page | null => {
    const stored = read(PAGE_KEY);
    return isPage(stored) ? stored : null;
  },
  setPage: (page: Page | null) => {
    write(PAGE_KEY, page);
  },
  hidden: () => read(HIDDEN_KEY) !== null,
  setHidden: (hidden: boolean) => {
    write(HIDDEN_KEY, hidden ? '1' : null);
  },
};

/** The step the bar shows (the stored one, else the server's resume step) and whether it is folded. */
export function useGuideState(resume: Page | null) {
  const stored = useSyncExternalStore(subscribe, guideStore.page);
  const hidden = useSyncExternalStore(subscribe, guideStore.hidden);
  return { page: stored ?? resume, hidden };
}
