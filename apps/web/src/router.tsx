import { lazy, Suspense } from 'react';
import { ThreadSkeleton } from '@/components/ui/skeleton';
import { createBrowserRouter, Navigate } from 'react-router';
import { ForgotPasswordPage } from './app/account/forgot-password-page';
import { ResetPasswordPage } from './app/account/reset-password-page';
import { InvitePage } from './app/account/invite-page';
import { SignUpPage } from './app/account/signup-page';
import { StartPage } from './app/account/start-page';
import { AgendaScreen } from './app/agenda/agenda-screen';
import { DatesEditor } from './app/agenda/dates-editor';
import { OldDatesRedirect } from './app/agenda/old-dates-redirect';
import { HoursEditor } from './app/agenda/hours-editor';
import { ProServicesEditor } from './app/agenda/hours-pages';
import { AccountScreen } from './app/account-settings/account-screen';
import { NotificationsScreen } from './app/account-settings/notifications-screen';
import { BusinessEditor } from './app/clinic/business-editor';
import { AreaEditor, FindEditor } from './app/clinic/area-editor';
import { ReactivationScreen } from './app/reactivation/reactivation-screen';
import { ClinicScreen } from './app/clinic/clinic-screen';
import { legacyRoutes } from './app/clinic/legacy-redirect';
import {
  AddressEditor,
  CalendarEditor,
  DiscountsEditor,
  PackagesEditor,
  ServicesEditor,
  TeamEditor,
  WhatsappEditor,
} from './app/clinic/list-editors';
import { OutsideEditor } from './app/assistant/outside-editor';
import { PaymentsEditor } from './app/clinic/payments-editor';
import { ChargeEditor } from './app/receivables/charge-editor';
import { ReceivablesEditor } from './app/receivables/receivables-editor';
import { AssistantScreen } from './app/assistant/assistant-screen';
import { AutonomyEditor } from './app/assistant/assistant-editors';
import { LoginPage } from './app/login/login-page';
import { ConversationScreen } from './app/inbox/conversation-screen';
import { InboxLayout, NoConversation } from './app/inbox/inbox-layout';
import { CustomerScreen } from './app/customers/customer-screen';
import { CustomersScreen } from './app/customers/customers-screen';
import { HomeScreen } from './app/home/home-screen';
import { QualityScreen } from './app/results/quality-screen';
import { AskRoute, ResultsRoute } from './app/results/results-access';
import { MoreScreen } from './app/screens/more-screen';
import { KnowledgeScreen } from './app/setup/knowledge-screen';
import { PlaybookScreen } from './app/assistant/playbook-screen';
import { AnamnesisScreen } from './app/assistant/anamnesis-screen';
import { PreregScreen } from './app/assistant/prereg-screen';
import { AnamnesisPage } from './app/anamnesis/anamnesis-page';
import { BookingPage } from './app/booking-link/booking-page';
import { ReviewScreen } from './app/whatsapp/review-screen';
import { GrowthScreen } from './app/growth/growth-screen';
import { ReferralScreen } from './app/referral/referral-screen';
import { ToneScreen } from './app/setup/tone-screen';
import { SimulatorScreen } from './app/simulator/simulator-screen';
import { LogsScreen } from './app/operator/logs-screen';
import { OperatorScreen } from './app/operator/operator-screen';
import { OperatorShell } from './app/operator/operator-shell';
import { UsageScreen } from './app/usage/usage-screen';
import { TeamInvitePage } from './app/team/team-invite-page';
import { SupportScreen } from './app/support/support-screen';
import { TeamScreen } from './app/team/team-screen';
import { BillingScreen } from './app/billing/billing-screen';
import { AppShell } from './app/shell/app-shell';
import { Route } from './routes';

const ConfigChatScreen = lazy(async () => ({
  default: (await import('./app/config-chat/config-chat-screen')).ConfigChatScreen,
}));

export const router = createBrowserRouter([
  { path: Route.login, element: <LoginPage /> },
  { path: Route.signUp, element: <SignUpPage /> },
  { path: Route.invite, element: <InvitePage /> },
  { path: Route.anamnesis, element: <AnamnesisPage /> },
  { path: Route.booking, element: <BookingPage /> },
  { path: Route.teamInvite, element: <TeamInvitePage /> },
  { path: Route.forgotPassword, element: <ForgotPasswordPage /> },
  { path: Route.resetPassword, element: <ResetPasswordPage /> },
  { path: Route.start, element: <StartPage /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to={Route.home} replace /> },
      {
        path: Route.conversations,
        element: <InboxLayout />,
        children: [
          { index: true, element: <NoConversation /> },
          { path: Route.conversation, element: <ConversationScreen /> },
        ],
      },
      { path: Route.agenda, element: <AgendaScreen /> },
      { path: Route.home, element: <HomeScreen /> },
      { path: Route.legacyToday, element: <Navigate to={Route.home} replace /> },
      { path: Route.customers, element: <CustomersScreen /> },
      { path: Route.reactivation, element: <ReactivationScreen /> },
      { path: Route.customer, element: <CustomerScreen /> },
      { path: Route.results, element: <ResultsRoute /> },
      { path: Route.quality, element: <QualityScreen /> },
      { path: Route.resultsAsk, element: <AskRoute /> },
      {
        path: Route.more,
        children: [
          { index: true, element: <MoreScreen /> },
          { path: Route.assistant, element: <AssistantScreen /> },
          { path: Route.assistantAutonomy, element: <AutonomyEditor /> },
          { path: Route.assistantPlaybook, element: <PlaybookScreen /> },
          { path: Route.assistantAnamnesis, element: <AnamnesisScreen /> },
          { path: Route.assistantPrereg, element: <PreregScreen /> },
          { path: Route.assistantOutside, element: <OutsideEditor /> },
          { path: Route.tone, element: <ToneScreen /> },
          { path: Route.knowledge, element: <KnowledgeScreen /> },
          { path: Route.simulator, element: <SimulatorScreen /> },
          { path: Route.clinic, element: <ClinicScreen /> },
          { path: Route.clinicBusiness, element: <BusinessEditor /> },
          { path: Route.clinicFind, element: <FindEditor /> },
          { path: Route.clinicArea, element: <AreaEditor /> },
          { path: Route.clinicServices, element: <ServicesEditor /> },
          { path: Route.clinicHours, element: <HoursEditor /> },
          { path: Route.clinicDates, element: <DatesEditor /> },
          { path: Route.clinicTimeOff, element: <OldDatesRedirect /> },
          { path: Route.clinicExceptions, element: <OldDatesRedirect /> },
          { path: Route.clinicProServices, element: <ProServicesEditor /> },
          { path: Route.clinicPackages, element: <PackagesEditor /> },
          { path: Route.clinicDiscounts, element: <DiscountsEditor /> },
          { path: Route.clinicAddress, element: <AddressEditor /> },
          { path: Route.clinicTeam, element: <TeamEditor /> },
          { path: Route.clinicPayments, element: <PaymentsEditor /> },
          { path: Route.clinicReceivables, element: <ReceivablesEditor /> },
          { path: Route.clinicCharge, element: <ChargeEditor /> },
          { path: Route.clinicCalendar, element: <CalendarEditor /> },
          { path: Route.clinicWhatsapp, element: <WhatsappEditor /> },
          { path: Route.account, element: <AccountScreen /> },
          { path: Route.accountNotifications, element: <NotificationsScreen /> },
          {
            // On its own chunk: only this screen needs the chat library.
            path: Route.configChat,
            element: (
              <Suspense fallback={<ThreadSkeleton />}>
                <ConfigChatScreen />
              </Suspense>
            ),
          },
          { path: Route.importReview, element: <ReviewScreen /> },
          { path: Route.usage, element: <UsageScreen /> },
          { path: Route.billing, element: <BillingScreen /> },
          { path: Route.team, element: <TeamScreen /> },
          { path: Route.growth, element: <GrowthScreen /> },
          { path: Route.referral, element: <ReferralScreen /> },
          { path: Route.support, element: <SupportScreen /> },
        ],
      },
      ...legacyRoutes(),
      // The guided setup went away (owner, 03/12/2026): old links land on Meu consultório.
      { path: Route.onboarding, element: <Navigate to={Route.clinic} replace /> },
    ],
  },
  {
    // Owner, 21/12/2026: the operator's own panel, outside any consultório's frame.
    element: <OperatorShell />,
    children: [
      { path: Route.operator, element: <OperatorScreen /> },
      { path: Route.operatorLogs, element: <LogsScreen /> },
    ],
  },
  { path: '*', element: <Navigate to={Route.home} replace /> },
]);
