import { JourneyStage } from './inbox-api';

// JOR-02 (H-126): where the patient is in the journey, in the professional's words. Plain text
// under the name, no badge: the header already carries the state and the actions.

const LABEL: Readonly<Record<JourneyStage, string>> = {
  [JourneyStage.newContact]: 'Primeiro contato',
  [JourneyStage.interest]: 'Perguntou o preço',
  [JourneyStage.serviceClarified]: 'Sem horário marcado',
  [JourneyStage.slotsOffered]: 'Viu os horários',
  [JourneyStage.bookingStarted]: 'Começou a agendar',
  [JourneyStage.booked]: 'Agendado',
  [JourneyStage.confirmed]: 'Presença confirmada',
  [JourneyStage.attended]: 'Compareceu',
  [JourneyStage.followUp]: 'Hora do retorno',
};
const PREFIX = 'Etapa:';

export function JourneyHint({ stage }: Readonly<{ stage: JourneyStage | null }>) {
  if (!stage) return null;
  return (
    <p className="shrink-0 truncate text-sm text-muted-foreground">
      <span className="max-md:sr-only">{PREFIX} </span>
      {LABEL[stage]}
    </p>
  );
}
