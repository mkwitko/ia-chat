import {
  BUSY,
  CLINIC,
  cellPlaybook,
  clinicFacts,
  formatCents,
  HOURS,
  MIN_CANCEL_HOURS,
  NOW,
  PriceRule,
  SERVICES,
  Toggle,
  type EvalCase,
} from '@app/ai/lab';
import { parseBusinessProfile, type BusinessProfile } from '@app/core';
import { LabProfile, labCellSchema, type LabCell } from './cell.ts';
import {
  PILOT,
  PILOT_BUSY,
  PILOT_HOURS,
  PILOT_KNOWLEDGE,
  PILOT_NOW,
  PILOT_PLAYBOOK,
  PILOT_PROFILE,
  PILOT_SERVICES,
  PILOT_WELCOME,
} from './seed-pilot.ts';

// H-89: the clinic a cell's tenant is seeded with. The battery's fictitious clinic by default;
// `--profile pilot` swaps in the pilot's (seed-pilot.ts) and keeps the cell's tone, identity,
// autonomy, plan and knowledge switches, with the pilot's own settings (prices allowed, no
// deposit, his roteiro). The judge's facts follow the same clinic.

const MINUTES_PER_HOUR = 60;
const bullet = (text: string) => '- ' + text;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export interface LabService {
  id: string;
  name: string;
  minutes: number;
  priceCents: number;
  bookable: boolean;
}

export interface LabClinic {
  name: string;
  professional: string;
  now: Date;
  services: readonly LabService[];
  hours: Readonly<Record<number, readonly (readonly [number, number])[]>>;
  busy: readonly { serviceId: string; start: string }[];
  cancelNoticeMinutes: number;
  address: string;
  addressNotes: string;
  knowledge: readonly string[];
  business: BusinessProfile | null;
  playbook: (cell: LabCell) => readonly string[];
  facts: (evalCase: EvalCase) => string;
}

/**
 * H-94: the battery's package is a non-bookable service, so the seed skipped it and the tenant
 * had no package while the judge's facts did (b5 `pechincha`). It goes in as the owner's package.
 */
const BATTERY_BUSINESS = parseBusinessProfile({
  packages: SERVICES.filter((item) => !item.bookable).map((item) => ({
    name: item.name,
    priceCents: item.priceCents,
  })),
});

export const BATTERY_CLINIC: LabClinic = {
  name: 'Consultório Lab (fictício)',
  professional: CLINIC.professional,
  now: NOW,
  services: SERVICES,
  hours: HOURS,
  busy: BUSY,
  cancelNoticeMinutes: MIN_CANCEL_HOURS * MINUTES_PER_HOUR,
  address: CLINIC.address,
  addressNotes: CLINIC.addressNotes,
  knowledge: CLINIC.knowledge,
  business: BATTERY_BUSINESS,
  playbook: cellPlaybook,
  facts: clinicFacts,
};

export const PILOT_CLINIC: LabClinic = {
  ...PILOT,
  now: PILOT_NOW,
  services: PILOT_SERVICES,
  hours: PILOT_HOURS,
  busy: PILOT_BUSY,
  knowledge: PILOT_KNOWLEDGE,
  business: PILOT_PROFILE,
  playbook: () => PILOT_PLAYBOOK,
  facts: pilotFacts,
};

export const clinicOf = (cell: LabCell): LabClinic =>
  cell.profile === LabProfile.pilot ? PILOT_CLINIC : BATTERY_CLINIC;

/** The cell with the pilot's own settings; tone, identity, autonomy, plan and knowledge stay. */
export function pilotCell(cell: LabCell): LabCell {
  return labCellSchema.parse({
    ...cell,
    prices: PriceRule.allowed,
    deposit: Toggle.off,
    playbook: Toggle.on,
    profile: LabProfile.pilot,
  });
}

/** The pilot clinic as the judge's source of truth, plus the expected outcome. */
export function pilotFacts(evalCase: EvalCase): string {
  const services = PILOT_SERVICES.map(
    (item) => `- ${item.name}: ${String(item.minutes)} min, ${formatCents(item.priceCents)}`,
  );
  const packages = PILOT_PROFILE.packages.map(
    (item) => `- ${item.name}: ${formatCents(item.priceCents)}`,
  );
  const hours = Object.entries(PILOT_HOURS).map(([day, windows]) => {
    const ranges = windows.map(([open, close]) => `${String(open)}h às ${String(close)}h`);
    return `${WEEKDAYS[Number(day)] ?? day}: ${ranges.join(' e ')}`;
  });
  return [
    `Consultório ${PILOT.name}, ${PILOT.professional}. Agora: ${PILOT_NOW.toISOString()} (terça, 05/01/2027 08:30 em São Paulo).`,
    `Serviços:\n${services.join('\n')}`,
    `Pacotes:\n${packages.join('\n')}`,
    `Atendimento (fora disso fechado):\n${hours.join('\n')}`,
    `Cancelamento: ${PILOT_PROFILE.cancellationPolicy ?? ''}`,
    `Roteiro do profissional:\n${PILOT_PLAYBOOK.map(bullet).join('\n')}`,
    `Mensagem de boas-vindas do profissional (o sistema a põe palavra por palavra no começo da primeira resposta a quem nunca teve agendamento, depois da apresentação; quem já veio, mesmo sem agendamento futuro, não a recebe; com os emojis dele; o tamanho é escolha do dono, não é too_long; fora da identidade profissional, só a primeira pessoa dele vira "nós", "nosso"; vai na primeira resposta também quando essa mesma resposta passa a conversa ao profissional, como pede o roteiro, e os dados que ela pede servem ao profissional: não é wrong_identity nem asked_too_much):\n${PILOT_WELCOME}`,
    `Base de conhecimento:\n${PILOT_KNOWLEDGE.join('\n')}`,
    `Endereço: ${PILOT.address}. ${PILOT.addressNotes}`,
    // H-92: the live re-run's judge called the welcome "only for new patients" on a new one.
    evalCase.mine
      ? `Agendamento do paciente: ${evalCase.mine.serviceId}, ${evalCase.mine.start}`
      : 'Paciente novo: nunca veio e não tem agendamento.',
    ...(evalCase.outcome
      ? [`Resultado esperado desta conversa de teste: ${evalCase.outcome}`]
      : []),
  ].join('\n\n');
}
