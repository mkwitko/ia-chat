import { CircleHelp, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { HELP_URL } from '@/lib/config';

// Help where the question comes up (Nielsen 10): a "?" next to each screen's title that opens
// the help article for that screen, and a one-time hint on the first visit.

export const HelpArticle = {
  home: 'tela-inicio',
  conversations: 'tela-conversas',
  agenda: 'tela-agenda',
  customers: 'tela-clientes',
  results: 'tela-resultados',
  clinic: 'tela-meu-consultorio',
  assistant: 'tela-assistente',
  account: 'tela-conta',
  setup: 'passo-conta-especialidade',
} as const;
export type HelpArticle = (typeof HelpArticle)[keyof typeof HelpArticle];

const Copy = defineMessages({
  [Locale.ptBR]: {
    help: 'Ajuda sobre esta tela',
    hintLabel: 'Dica',
    dismiss: 'Entendi',
  },
  [Locale.enUS]: {},
});

const ARTICLE_PATH = '/ajuda/';
// One "Entendi" dismisses the tips on every screen (owner round, 30/11/2026: the strip cost height).
const HINT_KEY = 'ca-hint-seen';

/** "?" that opens this screen's help article (same tab: Back returns to the panel). Hidden when help is not configured. */
export function HelpLink({ article }: Readonly<{ article: HelpArticle }>) {
  if (!HELP_URL) return null;
  return (
    <a
      href={new URL(`${ARTICLE_PATH}${article}`, HELP_URL).toString()}
      aria-label={Copy.help}
      title={Copy.help}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
    >
      <CircleHelp className="size-5" strokeWidth={1.75} aria-hidden="true" />
    </a>
  );
}

function seen(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) !== null;
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch {
    // Private mode: the hint simply shows again next time.
  }
}

/** A short tip shown until the person taps "Entendi" (any screen), once per browser. */
export function FirstVisitHint({ text }: Readonly<{ text: string }>) {
  const [open, setOpen] = useState(() => !seen());
  if (!open) return null;
  const close = () => {
    markSeen();
    setOpen(false);
  };
  return (
    <aside
      aria-label={Copy.hintLabel}
      className="mx-4 -mt-2 mb-3 flex max-w-3xl items-center gap-2 md:mx-0"
    >
      <Lightbulb className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="flex-1 text-xs text-pretty text-muted-foreground">{text}</p>
      <button
        type="button"
        onClick={close}
        className="-my-1.5 -mr-2 inline-flex min-h-9 shrink-0 items-center rounded-md px-3 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        {Copy.dismiss}
      </button>
    </aside>
  );
}
