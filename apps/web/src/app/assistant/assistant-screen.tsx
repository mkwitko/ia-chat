import {
  BookOpen,
  ClipboardList,
  Gauge,
  HeartHandshake,
  ListOrdered,
  MessageSquareText,
  PenLine,
  UserRoundPen,
  Send,
} from 'lucide-react';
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
  playbookSummary,
  anamnesisSummary,
  toneSummary,
} from './assistant-model';
import { usePlaybook } from './playbook-api';
import { useAnamnesis } from './anamnesis-api';
import { useProfile } from '../profile/profile-api';
import { OutsideCopy, outsideSummary } from './outside-copy';
import { PreregCopy } from './prereg-copy';
import { usePreregistration } from './prereg-api';
import { FeatureSwitches } from '../features/feature-switch';
import { FeatureKey, useFeatures } from '../features/features-api';
import { useAssistantSettings } from './settings-api';

/** How it answers: autonomy, introduction and the way it writes. */
function useHowItems(): SummaryItem[] {
  const settings = useAssistantSettings();
  const onboarding = useOnboarding();
  const playbook = usePlaybook();
  const outside = useOutsideItem();
  return [
    {
      label: Copy.autonomyAndIdentity,
      to: Route.assistantAutonomy,
      icon: Gauge,
      summary: summaryOf(settings, (data) => ({
        ...autonomySummary(data.autonomy),
        value: `${autonomySummary(data.autonomy).value} · ${identitySummary(data.identityMode).value}`,
      })),
    },
    {
      label: Copy.playbook,
      to: Route.assistantPlaybook,
      icon: ListOrdered,
      summary: summaryOf(playbook, (data) => playbookSummary(data.steps)),
    },
    {
      label: Copy.tone,
      to: Route.tone,
      icon: PenLine,
      summary: summaryOf(onboarding, (data) => toneSummary(data.checklist.tone)),
    },
    outside,
  ];
}

/** H-312: what is not about the clinic. */
function useOutsideItem(): SummaryItem {
  const profile = useProfile();
  return {
    label: OutsideCopy.title,
    to: Route.assistantOutside,
    icon: HeartHandshake,
    summary: summaryOf(profile, (data) => ({
      value: outsideSummary(data.profile),
      status: TopicStatus.done,
    })),
  };
}

/** H-81: the questionnaire the client answers before the first visit. */
function useAnamnesisItem(): SummaryItem {
  const anamnesis = useAnamnesis();
  return {
    label: Copy.anamnesis,
    to: Route.assistantAnamnesis,
    icon: ClipboardList,
    summary: summaryOf(anamnesis, anamnesisSummary),
  };
}

/** H-110: the administrative questions to a new patient, with the switch's state. */
function usePreregItem(): SummaryItem {
  const prereg = usePreregistration();
  const features = useFeatures();
  const on = features.data?.features.some(
    (s) => s.feature === FeatureKey.patientPreregistration && s.enabled,
  );
  return {
    label: PreregCopy.title,
    to: Route.assistantPrereg,
    icon: UserRoundPen,
    summary: summaryOf({ data: prereg.data, isError: prereg.isError }, (data) => ({
      value: on ? PreregCopy.summaryOn(data.fields.length) : PreregCopy.summaryOff,
      status: on ? TopicStatus.done : TopicStatus.optional,
    })),
  };
}

/** What it knows, what it sends by itself, and the test. */
function useWhatItems(): SummaryItem[] {
  const knowledge = useKnowledge();
  const followUp = useLeadFollowUp();
  const review = useReviewRequest();
  const anamnesisItem = useAnamnesisItem();
  const preregItem = usePreregItem();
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
    preregItem,
    anamnesisItem,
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
        </header>
        <Group title={Copy.howHeading} items={how} />
        <Group title={Copy.whatHeading} items={what} />
        <Switches />
      </div>
    </section>
  );
}

const ABILITIES = [
  FeatureKey.audioTranscription,
  FeatureKey.ocrIdCard,
  FeatureKey.ocrMedicalRequest,
] as const;
/** Rarely changed: kept behind one line so the screen stays short. */
const ADVANCED = [
  FeatureKey.packageBalance,
  FeatureKey.recoveredReport,
  FeatureKey.qualityReport,
  FeatureKey.crm,
] as const;

/** The feature switches that have no screen of their own (the Recursos screen is gone, H-56). */
function Switches() {
  return (
    <section className="grid gap-4 px-4 md:px-0">
      <h2 className="text-lg">{Copy.abilitiesHeading}</h2>
      <FeatureSwitches features={ABILITIES} />
      <details className="grid gap-4">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
          {Copy.advancedSummary}
        </summary>
        <FeatureSwitches features={ADVANCED} />
      </details>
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
