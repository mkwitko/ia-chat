import { Route } from '@/routes';
import { CardSkeleton } from '@/components/ui/skeleton';
import { CalendarConnect } from '../calendar/calendar-section';
import { TeamSwitch, useChosenProfessional } from '../agenda/hours-editor';
import { ProfessionalCopy } from '../agenda/professional-copy';
import { LoadError } from '../inbox/query-states';
import { PackagesSection } from '../profile/packages-section';
import { PlacesSection } from '../profile/places-section';
import { TeamSection } from '../profile/team-section';
import { EditorScreen, MoreOptions, SubPages } from '../screens/editor-screen';
import { useProfile } from '../profile/profile-api';
import { ServiceList } from '../setup/service-list';
import { useServices } from '../setup/setup-api';
import { CommonCopy } from '../setup/setup-copy';
import { useQrStatus } from '../whatsapp/qr-api';
import { QrSection } from '../whatsapp/qr-section';
import { WhatsappConnect } from '../whatsapp/whatsapp-section';
import { ClinicCopy, EditorCopy } from './clinic-copy';

// Editors whose items save one by one (a service, an address): no page-wide "Salvar".

const BACK = { to: Route.clinic, label: ClinicCopy.back };

/** Meu consultório › Serviços e preços: the services; the packages open on their own page. */
export function ServicesEditor() {
  const services = useServices();
  const packages = useProfile().data?.profile.packages.length ?? 0;
  return (
    <EditorScreen title={ClinicCopy.services} intro={EditorCopy.servicesIntro} back={BACK}>
      {services.isPending && <CardSkeleton />}
      {services.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void services.refetch()} />
      )}
      {services.data && (
        <ServiceList
          services={services.data.services}
          pricesForbidden={services.data.pricesForbidden}
        />
      )}
      <SubPages
        rows={[
          {
            label: EditorCopy.packagesHeading,
            hint: packages ? ClinicCopy.packageCount(packages) : EditorCopy.noPackages,
            to: Route.clinicPackages,
          },
        ]}
      />
    </EditorScreen>
  );
}

/** Serviços e preços › Pacotes: its own page, so each editor holds one task. */
export function PackagesEditor() {
  return (
    <EditorScreen
      title={EditorCopy.packagesHeading}
      intro={EditorCopy.packagesIntro}
      back={{ to: Route.clinicServices, label: ClinicCopy.services }}
    >
      <PackagesSection titled={false} />
    </EditorScreen>
  );
}

export function AddressEditor() {
  return (
    <EditorScreen title={ClinicCopy.address} intro={EditorCopy.addressIntro} back={BACK}>
      <PlacesSection />
    </EditorScreen>
  );
}

export function TeamEditor() {
  return (
    <EditorScreen title={ClinicCopy.team} intro={EditorCopy.teamIntro} back={BACK}>
      <TeamSection />
    </EditorScreen>
  );
}

/** H-45: with a team, each professional connects their own Google; the switch picks whose. */
export function CalendarEditor() {
  const chooser = useChosenProfessional();
  const { chosen } = chooser;
  const several = chooser.team.length > 1 && chosen;
  return (
    <EditorScreen title={ClinicCopy.calendar} intro={EditorCopy.calendarIntro} back={BACK} bare>
      <TeamSwitch chooser={chooser} />
      {several && <h2 className="text-lg">{ProfessionalCopy.calendarOf(chosen.name)}</h2>}
      <CalendarConnect key={chosen?.id} />
    </EditorScreen>
  );
}

/** The official connection first; the QR code stays folded as the other way (spec 03). */
export function WhatsappEditor() {
  const qr = useQrStatus().data;
  return (
    <EditorScreen title={ClinicCopy.whatsapp} intro={EditorCopy.whatsappIntro} back={BACK}>
      <WhatsappConnect />
      {qr && (qr.available || qr.channel) && (
        <MoreOptions>
          <QrSection />
        </MoreOptions>
      )}
    </EditorScreen>
  );
}
