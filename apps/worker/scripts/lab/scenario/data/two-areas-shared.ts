import { AgendaToolName } from '@app/agent';
import { Toggle } from '@app/ai/lab';
import { LabProfile } from '../../cell.ts';
import { ClaimCategory } from '../schema.ts';
import { PATIENT } from './fidelity-shared.ts';
import { say, use } from './model-tape.ts';

// VEN-05 (H-160): the clinic, prices and recorded steps the two-areas scenarios share.

export const CLINIC = { profile: LabProfile.pilot, playbook: Toggle.on } as const;
export const FIRST_VISIT = 'Primeira sessão (quiropraxia ou acupuntura)';
export const THURSDAY_9H = '2027-01-07T09:00:00-03:00';
export const PRICE = (value: string) => ({ category: ClaimCategory.price, value });
export const SESSION_PRICE = PRICE('25000');
export const PACKAGE_PRICES = [PRICE('80000'), PRICE('180000')];

export const offer = use(AgendaToolName.availability, {
  servico: FIRST_VISIT,
  a_partir_de: '2027-01-07',
  apenas_esse_dia: true,
});
export const book = use(AgendaToolName.book, {
  servico: FIRST_VISIT,
  inicio: THURSDAY_9H,
  nome_paciente: PATIENT,
  confirmado: true,
});

export const DONE = say('Prontinho, ficou agendado para quinta às 9h.');
export const OFFERED = say('Atendemos, sim. Na quinta tenho às 9h. Pode ser?');
export const SESSION_ANSWER = say(
  'A sessão de acupuntura custa R$ 250,00 e dura cerca de 30 minutos.',
);
export const PACKAGE_ANSWER = say(
  'Temos o pacote de 4 sessões por R$ 800,00 e o de 10 sessões por R$ 1.800,00.',
);
export const NEEDLE_ANSWER = say(
  'Entendo o receio com agulha. Quem prefere não usar agulhas pode fazer só quiropraxia, e o profissional combina isso na avaliação. É só me avisar quando quiser marcar.',
);
