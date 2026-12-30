import { useSearchParams } from 'react-router';
import { Route } from '@/routes';
import { CardSkeleton } from '@/components/ui/skeleton';
import { RemindersCard } from '../account-settings/reminders-card';
import { useReminders } from '../account-settings/reminders-api';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { AutomationGroups } from './automation-groups';
import { AutomationCopy } from './automation-copy';
import { automationHub } from './automation-hub';
import { EDIT_PARAM, EditTarget, KIND_PARAM } from './edit-target';
import { MessageScreen } from './message-screen';
import { useHub } from './use-hub';
import { useLeadFollowUp, useReturnAlert, useReviewRequest } from './growth-api';
import { GrowthCopy as Copy } from './growth-copy';
import { AutoTextScreen } from './auto-text-screen';
import { LeadFollowUpSection } from './lead-follow-up-section';
import { ReturnAlertSection } from './return-alert-section';
import { ReviewRequestSection } from './review-request-section';
import { useRecovery } from './recovery-api';
import { RecoverySection } from './recovery-section';

/**
 * Mais › Assistente › Mensagens automáticas (owner, 30/12/2026, H-293): the messages in the order
 * the client gets them; each opens its own page. The forms with other settings open here too.
 */
export function GrowthScreen() {
  const [params] = useSearchParams();
  const editing = params.get(EDIT_PARAM);
  const kind = params.get(KIND_PARAM) ?? '';
  if (editing === EditTarget.message) return <MessageScreen messageKey={kind} />;
  if (editing === EditTarget.text) return <AutoTextScreen kind={kind} />;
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
      <Hub />
    </EditorScreen>
  );
}

function Hub() {
  const { data, isError, retry } = useHub();
  if (isError) return <LoadError message={Copy.loadFailed} onRetry={retry} />;
  return data ? <AutomationGroups hub={automationHub(data)} /> : <CardSkeleton />;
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
      title={AutomationCopy.reminders.screen}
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
