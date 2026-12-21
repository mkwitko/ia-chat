import {
  CalendarDays,
  Clock,
  GraduationCap,
  ListChecks,
  MapPin,
  MessageCircle,
  Store,
  Users,
  Wallet,
  Banknote,
} from 'lucide-react';
import { Route } from '@/routes';
import { useAvailability } from '../agenda/agenda-api';
import { useOnboarding } from '../onboarding/onboarding-api';
import { useCalendarStatus } from '../calendar/calendar-api';
import { usePlaces, useProfessionals, useProfile } from '../profile/profile-api';
import type { SummaryItem } from '../screens/summary-list';
import { HelpArticle } from '../screens/screen-help';
import { SummaryScreen } from '../screens/summary-screen';
import { useServices } from '../setup/setup-api';
import { useSetupCheck } from '../setup-check/setup-check-api';
import { SetupCheckCard } from '../setup-check/setup-check-card';
import { useQrStatus } from '../whatsapp/qr-api';
import { useWhatsappStatus } from '../whatsapp/whatsapp-api';
import { ActivateCard } from './activate-card';
import { ClinicCopy as Copy } from './clinic-copy';
import { usePayments } from '../receivables/receivables-api';
import { ReceivablesCopy } from '../receivables/receivables-copy';
import { receivablesSummary } from '../receivables/receivables-model';
import {
  addressSummary,
  areaSummary,
  businessSummary,
  calendarSummary,
  hoursSummary,
  paymentsSummary,
  servicesSummary,
  teamSummary,
  summaryOf,
  TopicStatus,
  whatsappSummary,
} from './clinic-model';

/** Sua área: the main area and how many others (owner, 02/12/2026). */
function useAreaItem(): SummaryItem {
  const profile = useProfile();
  const onboarding = useOnboarding();
  return {
    label: Copy.area,
    to: Route.clinicArea,
    icon: GraduationCap,
    summary: summaryOf(onboarding, (data) =>
      areaSummary(
        data.specialties.find((option) => option.specialty === data.specialty)?.label,
        profile.data?.profile.areas?.length ?? 0,
      ),
    ),
  };
}

/** Name, services, hours and address: what the assistant tells patients. */
function useAboutItems(): SummaryItem[] {
  const profile = useProfile();
  const services = useServices();
  const places = usePlaces();
  const availability = useAvailability();
  return [
    {
      label: Copy.business,
      to: Route.clinicBusiness,
      icon: Store,
      summary: summaryOf(profile, (data) => businessSummary(data.name, data.profile.description)),
    },
    useAreaItem(),
    {
      label: Copy.services,
      to: Route.clinicServices,
      icon: ListChecks,
      summary: summaryOf(services, (data) =>
        servicesSummary(data.services.length, profile.data?.profile.packages.length ?? 0),
      ),
    },
    {
      label: Copy.hours,
      to: Route.clinicHours,
      icon: Clock,
      summary: summaryOf(availability, (data) => hoursSummary(data.rules)),
    },
    {
      label: Copy.address,
      to: Route.clinicAddress,
      icon: MapPin,
      summary: summaryOf(places, (data) =>
        addressSummary(data.locations.map((place) => place.address)),
      ),
    },
  ];
}

/** The "Recebimentos" row: optional, it never blocks the guide. */
function useReceivablesItem(): SummaryItem {
  const payments = usePayments();
  return {
    label: ReceivablesCopy.title,
    to: Route.clinicReceivables,
    icon: Banknote,
    summary: summaryOf(payments, receivablesSummary),
  };
}

/** Who serves, how they are paid, and the WhatsApp and Google Agenda connections. */
function useRunningItems(): SummaryItem[] {
  const profile = useProfile();
  const team = useProfessionals();
  const calendar = useCalendarStatus();
  const whatsapp = useWhatsappStatus();
  const receivables = useReceivablesItem();
  const qr = useQrStatus().data?.channel ?? null;
  return [
    {
      label: Copy.team,
      to: Route.clinicTeam,
      icon: Users,
      summary: summaryOf(team, (data) =>
        teamSummary(data.professionals.map((member) => member.name)),
      ),
    },
    {
      label: Copy.payments,
      to: Route.clinicPayments,
      icon: Wallet,
      summary: summaryOf(profile, (data) =>
        paymentsSummary(data.profile.paymentMethods, data.cancelNoticeMinutes),
      ),
    },
    receivables,
    {
      label: Copy.whatsapp,
      to: Route.clinicWhatsapp,
      icon: MessageCircle,
      summary: summaryOf(whatsapp, (data) => whatsappSummary(data.channel, qr)),
    },
    {
      label: Copy.calendar,
      to: Route.clinicCalendar,
      icon: CalendarDays,
      summary: summaryOf(calendar, calendarSummary),
    },
  ];
}

/** Meu consultório (owner, 26/11/2026): a summary, one row per topic, each opening its editor. */
export function ClinicScreen() {
  const items = [...useAboutItems(), ...useRunningItems()];
  // H-128: also no blocker of the setup check (a visible service, someone to perform it).
  const blocked = useSetupCheck().data?.blocked ?? true;
  const done = items.every((item) => item.summary && item.summary.status !== TopicStatus.todo);
  const ready = done && !blocked;
  return (
    <SummaryScreen
      title={Copy.title}
      intro={Copy.intro}
      items={items}
      help={HelpArticle.clinic}
      top={
        <>
          <ActivateCard ready={ready} />
          <SetupCheckCard />
        </>
      }
    />
  );
}
