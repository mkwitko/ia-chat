import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { AreaDetails } from '../onboarding/area-details';
import { useOnboarding } from '../onboarding/onboarding-api';
import { FindSection } from '../onboarding/find-section';
import { SpecialtyPicker } from '../onboarding/specialty-picker';
import { EditorScreen } from '../screens/editor-screen';
import { CommonCopy } from '../setup/setup-copy';
import { ClinicCopy } from './clinic-copy';

// Owner, 02/12/2026: everything the setup asks lives in Meu consultório too, on the same pieces.

/** Meu consultório › Sua área: the main area and the others; each change saves on its own. */
export function AreaEditor() {
  const onboarding = useOnboarding();
  return (
    <EditorScreen
      title={ClinicCopy.area}
      intro={ClinicCopy.areaIntro}
      back={{ to: Route.clinic, label: ClinicCopy.back }}
    >
      {onboarding.isPending && <CardSkeleton />}
      {onboarding.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void onboarding.refetch()} />
      )}
      {onboarding.data && (
        <>
          <SpecialtyPicker view={onboarding.data} />
          {onboarding.data.specialty && (
            <AreaDetails view={onboarding.data} withAbout={false} withExtras />
          )}
        </>
      )}
    </EditorScreen>
  );
}

/** Meu consultório › Nome e apresentação › Buscar meus dados: the setup's "find" step. */
export function FindEditor() {
  return (
    <EditorScreen
      title={ClinicCopy.find}
      intro={ClinicCopy.findIntro}
      back={{ to: Route.clinicBusiness, label: ClinicCopy.business }}
    >
      <FindSection />
    </EditorScreen>
  );
}
