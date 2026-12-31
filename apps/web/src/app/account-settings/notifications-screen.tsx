import { CalendarClock, ChartColumn, Sunrise } from 'lucide-react';
import { Route } from '@/routes';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { DailySummary } from '../agenda/daily-summary-time';
import { NightlySummary } from '../agenda/summary-time';
import { EditorScreen } from '../screens/editor-screen';
import { WeeklyReportToggle } from '../screens/weekly-report-toggle';
import { AccountCopy } from './account-copy';
import { NoticeCard, NoticeGroup } from './notice-card';
import { NotificationsCopy as Copy } from './notifications-copy';
import { NoticeChoices } from './notice-choices';
import { PushCard } from './push-card';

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
          <NoticeChoices index={1} />
          <NoticeCard icon={ChartColumn} index={2}>
            <WeeklyReportToggle />
          </NoticeCard>
          <NoticeCard icon={CalendarClock} index={3}>
            <NightlySummary />
          </NoticeCard>
          <NoticeCard icon={Sunrise} index={4}>
            <DailySummary />
          </NoticeCard>
        </NoticeGroup>
        <Button asChild variant="outline" className="justify-self-start">
          <Link to={Route.growth}>{Copy.toClientMessages}</Link>
        </Button>
      </div>
    </EditorScreen>
  );
}
