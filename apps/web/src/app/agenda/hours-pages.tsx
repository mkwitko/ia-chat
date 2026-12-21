import { Route } from '@/routes';
import { ClinicCopy, EditorCopy } from '../clinic/clinic-copy';
import { EditorScreen } from '../screens/editor-screen';
import { TeamSwitch, useChosenProfessional } from './hours-editor';
import { ProfessionalServices } from './professional-services';

// Pages under Meu consultório › Horários (round 3: one task per editor).

const BACK = { to: Route.clinicHours, label: ClinicCopy.hours };

/** Horários › Quem faz cada serviço (Clínica): the services of the chosen professional. */
export function ProServicesEditor() {
  const chooser = useChosenProfessional();
  const { chosen } = chooser;
  return (
    <EditorScreen title={EditorCopy.proServices} back={BACK}>
      <TeamSwitch chooser={chooser} />
      {chosen && <ProfessionalServices key={chosen.id} professionalId={chosen.id} />}
    </EditorScreen>
  );
}
