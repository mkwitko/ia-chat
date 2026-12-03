import { BookOpen, Gauge, MessageSquareText, PenLine, Send, UserRound } from 'lucide-react';
import { MoreCopy } from '@/copy';
import { Route } from '@/routes';
import { summaryOf, TopicStatus } from '../clinic/clinic-model';
import { useLeadFollowUp, useReviewRequest } from '../growth/growth-api';
import { useOnboarding } from '../onboarding/onboarding-api';
import { StatusCopy } from '../clinic/clinic-copy';
import type { SummaryItem } from '../screens/summary-list';
import { HelpArticle, HelpLink } from '../screens/screen-help';
import { BackLink } from '../screens/back-link';
import { SummaryList } from '../screens/summary-list';
import { useKnowledge } from '../setup/setup-api';
import {
  AssistantSummaryCopy as Copy,
  autonomySummary,
  identitySummary,
  knowledgeSummary,
  messagesSummary,
  toneSummary,
} from './assistant-model';
import { useAssistantSettings } from './settings-api';

/** How it answers: autonomy, introduction and the way it writes. */
function useHowItems(): SummaryItem[] {
  const settings = useAssistantSettings();
  const onboarding = useOnboarding();
  return [
    {
      label: Copy.autonomy,
      to: Route.assistantAutonomy,
      icon: Gauge,
      summary: summaryOf(settings, (data) => autonomySummary(data.autonomy)),
    },
    {
      label: Copy.identity,
      to: Route.assistantIdentity,
      icon: UserRound,
      summary: summaryOf(settings, (data) => identitySummary(data.identityMode)),
    },
    {
      label: Copy.tone,
      to: Route.tone,
      icon: PenLine,
      summary: summaryOf(onboarding, (data) => toneSummary(data.checklist.tone)),
    },
  ];
}

/** What it knows, what it sends by itself, and the test. */
function useWhatItems(): SummaryItem[] {
  const knowledge = useKnowledge();
  const followUp = useLeadFollowUp();
  const review = useReviewRequest();
  const messages = {
    data: followUp.data && review.data ? { lead: followUp.data, ask: review.data } : undefined,
    isError: followUp.isError || review.isError,
  };
  return [
    {
      label: Copy.knowledge,
      to: Route.knowledge,
      icon: BookOpen,
      summary: summaryOf(knowledge, (data) =>
        knowledgeSummary(data.items.length, data.unanswered.length),
      ),
    },
    {
      label: Copy.messages,
      to: Route.growth,
      icon: Send,
      summary: summaryOf(messages, (data) =>
        messagesSummary(data.lead.feature.enabled, data.ask.feature.enabled),
      ),
    },
    {
      label: Copy.test,
      to: Route.simulator,
      icon: MessageSquareText,
      summary: { value: Copy.testHint },
      verb: StatusCopy.test,
    },
  ];
}

/** Assistente (owner, 26/11/2026; two groups since 03/12/2026): one card per topic, each opening its editor. */
export function AssistantScreen() {
  const how = useHowItems();
  const what = useWhatItems();
  const items = [...how, ...what];
  const left = items.filter((item) => item.summary?.status === TopicStatus.todo).length;
  const loaded = items.every((item) => item.summary !== undefined);
  return (
    <section className="w-full pb-20 md:px-8 xl:px-12">
      <BackLink to={Route.more} label={MoreCopy.title} className="mt-3 px-4 md:mt-6 md:px-0" />
      <div className="mt-4 grid gap-8 md:mt-6 md:gap-10">
        <header className="grid max-w-2xl gap-2 px-4 md:px-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl">{Copy.title}</h1>
            <HelpLink article={HelpArticle.assistant} />
          </div>
          <p className="text-base text-muted-foreground">{Copy.intro}</p>
          {loaded && left > 0 && (
            <p role="status" className="pt-1 text-sm font-medium">
              {StatusCopy.waiting(left)}
            </p>
          )}
        </header>
        <Group title={Copy.howHeading} items={how} />
        <Group title={Copy.whatHeading} items={what} />
      </div>
    </section>
  );
}

function Group({ title, items }: Readonly<{ title: string; items: SummaryItem[] }>) {
  return (
    <section className="grid gap-4 px-4 md:px-0">
      <h2 className="text-lg">{title}</h2>
      <SummaryList items={items} />
    </section>
  );
}
