import { CalendarClock, ChartColumn, Sunrise } from 'lucide-react';
import { Route } from '@/routes';
import { CardSkeleton } from '@/components/ui/skeleton';
import { DailySummary } from '../agenda/daily-summary-time';
import { NightlySummary } from '../agenda/summary-time';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { WeeklyReportToggle } from '../screens/weekly-report-toggle';
import { AccountCopy } from './account-copy';
import { ConfirmationCard, FollowUpCard, ReviewCard } from './client-notices';
import { NoticeCard, NoticeGroup } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';
import { PushCard } from './push-card';
import { RemindersCard } from './reminders-card';
import { useReminders } from './reminders-api';

/** Conta › Avisos (owner, 03/12/2026): every notice, for the professional and for the clients. */
export function NotificationsScreen() {
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.account, label: AccountCopy.title }}
      bare
    >
      <div className="grid gap-10">
        <NoticeGroup title={Copy.forYou} hint={Copy.forYouHint}>
          <PushCard index={0} />
          <NoticeCard icon={ChartColumn} index={1}>
            <WeeklyReportToggle />
          </NoticeCard>
          <NoticeCard icon={CalendarClock} index={2}>
            <NightlySummary />
          </NoticeCard>
          <NoticeCard icon={Sunrise} index={3}>
            <DailySummary />
          </NoticeCard>
        </NoticeGroup>
        <NoticeGroup title={Copy.forClients} hint={Copy.forClientsHint}>
          <ClientReminders />
          <FollowUpCard index={5} />
          <ReviewCard index={6} />
        </NoticeGroup>
      </div>
    </EditorScreen>
  );
}

function ClientReminders() {
  const reminders = useReminders();
  if (reminders.isPending) return <CardSkeleton />;
  if (!reminders.data)
    return <LoadError message={Copy.loadFailed} onRetry={() => void reminders.refetch()} />;
  return (
    <>
      <ConfirmationCard text={reminders.data.preview.confirmation} index={3} />
      <RemindersCard view={reminders.data} index={4} />
    </>
  );
}
