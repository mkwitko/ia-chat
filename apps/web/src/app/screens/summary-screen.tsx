import { Route } from '@/routes';
import { MoreCopy } from '@/copy';
import { StatusCopy } from '../clinic/clinic-copy';
import { TopicStatus } from '../clinic/clinic-model';
import { BackLink } from './back-link';
import { HelpLink, type HelpArticle } from './screen-help';
import { SummaryList, type SummaryItem } from './summary-list';

interface SummaryScreenProps {
  title: string;
  intro: string;
  items: readonly SummaryItem[];
  help?: HelpArticle;
}

/** A settings page as a summary (owner, 26/11/2026): title, one line, how much is left, the rows. */
export function SummaryScreen({ title, intro, items, help }: Readonly<SummaryScreenProps>) {
  const left = items.filter((item) => item.summary?.status === TopicStatus.todo).length;
  const loaded = items.every((item) => item.summary !== undefined);
  const tracked = items.some((item) => item.summary?.status);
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
          {loaded && tracked && (
            <p role="status" className="pt-1 text-sm font-medium">
              {left ? StatusCopy.waiting(left) : StatusCopy.allDone}
            </p>
          )}
        </div>
        <SummaryList items={items} />
      </div>
    </section>
  );
}
