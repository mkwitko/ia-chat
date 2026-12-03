import type { ReactNode } from 'react';
import { Route } from '@/routes';
import { MoreCopy } from '@/copy';
import { BackLink } from './back-link';
import { HelpLink, type HelpArticle } from './screen-help';
import { SummaryList, type SummaryItem } from './summary-list';

interface SummaryScreenProps {
  title: string;
  intro: string;
  items: readonly SummaryItem[];
  help?: HelpArticle;
  /** Shown above the rows (Meu consultório: the card that turns the assistant on). */
  top?: ReactNode;
}

/**
 * A settings page as a summary (owner, 26/11/2026): title, one line, the rows. The "Falta N itens"
 * count went away (owner, 03/12/2026); each row still says Feito or Falta configurar.
 */
export function SummaryScreen({ title, intro, items, help, top }: Readonly<SummaryScreenProps>) {
  return (
    <section className="w-full pb-20 md:px-8 xl:px-12">
      <BackLink to={Route.more} label={MoreCopy.title} className="mt-3 px-4 md:mt-6 md:px-0" />
      <div className="mt-4 grid gap-8 md:mt-6 md:gap-10">
        <div className="grid max-w-2xl gap-2 px-4 md:px-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl">{title}</h1>
            {help && <HelpLink article={help} />}
          </div>
          <p className="text-base text-muted-foreground">{intro}</p>
        </div>
        {top}
        <SummaryList items={items} />
      </div>
    </section>
  );
}
