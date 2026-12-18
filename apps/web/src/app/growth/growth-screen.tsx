import { useSearchParams } from 'react-router';
import { Route } from '@/routes';
import { CardSkeleton } from '@/components/ui/skeleton';
import { RemindersCard } from '../account-settings/reminders-card';
import { useReminders } from '../account-settings/reminders-api';
import { FeatureSwitch } from '../features/feature-switch';
import { FeatureKey, useFeatures } from '../features/features-api';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { AutomationCard } from './automation-card';
import { AutomationCopy } from './automation-copy';
import { automationCards, EDIT_PARAM, EditTarget } from './automation-model';
import { useLeadFollowUp, useReturnAlert, useReviewRequest } from './growth-api';
import { GrowthCopy as Copy } from './growth-copy';
import { LeadFollowUpSection } from './lead-follow-up-section';
import { ReturnAlertSection } from './return-alert-section';
import { ReviewRequestSection } from './review-request-section';
import { useRecovery } from './recovery-api';
import { RecoverySection } from './recovery-section';

/**
 * Mais › Assistente › Mensagens automáticas (owner, 03/12/2026): one card per message the assistant
 * sends on its own. M-10 and M-12 (spec 11) open their forms here; the rest link to their screen.
 */
export function GrowthScreen() {
  const [params] = useSearchParams();
  const editing = params.get(EDIT_PARAM);
  if (editing === EditTarget.reminders) return <RemindersScreen />;
  if (editing === EditTarget.followUp || editing === EditTarget.review)
    return <EditScreen target={editing} />;
  if (editing === EditTarget.returnAlert) return <ReturnAlertScreen />;
  return (
    <EditorScreen
      title={Copy.title}
      intro={AutomationCopy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
      bare
    >
      <div className="grid gap-6">
        <Rules />
        <Hub />
        <FeatureSwitch feature={FeatureKey.satisfactionSurvey} />
      </div>
    </EditorScreen>
  );
}

function Hub() {
  const queries = [
    useFeatures(),
    useLeadFollowUp(),
    useReviewRequest(),
    useReminders(),
    useReturnAlert(),
  ] as const;
  const [features, followUp, review, reminders, returnAlert] = queries;
  if (queries.some((query) => query.isError))
    return (
      <LoadError
        message={Copy.loadFailed}
        onRetry={() => {
          for (const query of queries) void query.refetch();
        }}
      />
    );
  if (!features.data || !followUp.data || !review.data || !reminders.data || !returnAlert.data)
    return <CardSkeleton />;
  const cards = automationCards({
    features: features.data.features,
    followUp: followUp.data,
    review: review.data,
    reminders: reminders.data,
    returnAlert: returnAlert.data,
  });
  return (
    <ul className="grid auto-rows-fr gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {cards.map((card, index) => (
        <AutomationCard key={card.key} card={card} index={index} />
      ))}
    </ul>
  );
}

/** The guardrails every automatic message keeps, short and always in sight. */
function Rules() {
  const rules = AutomationCopy.rules;
  return (
    <section aria-label={rules.heading} className="grid gap-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{rules.heading}</h2>
      <ul className="flex flex-wrap gap-2">
        {rules.items.map((rule) => (
          <li key={rule} className="rounded-full bg-muted px-3 py-1.5 text-sm">
            {rule}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** M-10 or M-12 on its own, with the way back to the cards. */
function EditScreen({ target }: Readonly<{ target: EditTarget }>) {
  const followUp = useLeadFollowUp();
  const review = useReviewRequest();
  const recovery = useRecovery();
  const query = target === EditTarget.followUp ? followUp : review;
  const title = target === EditTarget.followUp ? Copy.followUp.heading : Copy.review.heading;
  return (
    <EditorScreen title={title} back={{ to: Route.growth, label: AutomationCopy.back }} bare>
      {query.isPending && <CardSkeleton />}
      {query.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void query.refetch()} />
      )}
      {target === EditTarget.followUp && followUp.data && (
        <div className="grid gap-6 xl:grid-cols-2">
          <LeadFollowUpSection view={followUp.data} />
          {recovery.data && <RecoverySection view={recovery.data} />}
        </div>
      )}
      {target === EditTarget.review && review.data && <ReviewRequestSection view={review.data} />}
    </EditorScreen>
  );
}

/** The reminders before the appointment: which ones go out, on their own page. */
function RemindersScreen() {
  const reminders = useReminders();
  return (
    <EditorScreen
      title={AutomationCopy.items.reminders.title}
      back={{ to: Route.growth, label: AutomationCopy.back }}
      bare
    >
      {reminders.isPending && <CardSkeleton />}
      {reminders.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void reminders.refetch()} />
      )}
      {reminders.data && <RemindersCard view={reminders.data} index={0} />}
    </EditorScreen>
  );
}

/** The return alert: how many days after the last visit, on its own page. */
function ReturnAlertScreen() {
  const view = useReturnAlert();
  return (
    <EditorScreen
      title={AutomationCopy.items.returnAlert.title}
      back={{ to: Route.growth, label: AutomationCopy.back }}
      bare
    >
      {view.isPending && <CardSkeleton />}
      {view.isError && <LoadError message={Copy.loadFailed} onRetry={() => void view.refetch()} />}
      {view.data && <ReturnAlertSection view={view.data} />}
    </EditorScreen>
  );
}
