import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import {
  ConsentCategory,
  ConsentKind,
  ConsentSource,
  LostReason,
  Origin,
  Stage,
} from './customers-types';

// pt-BR labels for the fixed vocabularies (RN-56: plain words, second person).

export const StageLabel: Record<Stage, string> = defineMessages({
  [Locale.ptBR]: {
    [Stage.newContact]: 'Novo contato',
    [Stage.booked]: 'Agendado',
    [Stage.attended]: 'Cliente',
    [Stage.notBooked]: 'Não agendou',
    [Stage.lost]: 'Sem retorno',
  },
  [Locale.enUS]: {},
});

/** One line under the filter: what the chosen stage means (the stage is set by what happened). */
export const StageHelp: Record<Stage, string> = defineMessages({
  [Locale.ptBR]: {
    [Stage.newContact]: 'Novo contato: escreveu para você e ainda não marcou atendimento.',
    [Stage.booked]: 'Agendado: tem um atendimento marcado.',
    [Stage.attended]: 'Cliente: já veio a pelo menos um atendimento.',
    [Stage.notBooked]: 'Não agendou: conversou, mas não marcou, ou só cancelou ou faltou.',
    [Stage.lost]: 'Sem retorno: você marcou que a pessoa não vai voltar.',
  },
  [Locale.enUS]: {},
});

export const OriginLabel: Record<Origin, string> = defineMessages({
  [Locale.ptBR]: {
    [Origin.whatsappDirect]: 'Veio direto pelo WhatsApp',
    [Origin.referral]: 'Veio por indicação',
    [Origin.site]: 'Veio pelo site',
    [Origin.adClick]: 'Veio por anúncio',
    [Origin.imported]: 'Importado',
    [Origin.manual]: 'Cadastrado por você',
  },
  [Locale.enUS]: {},
});

export const LostReasonLabel: Record<LostReason, string> = defineMessages({
  [Locale.ptBR]: {
    [LostReason.price]: 'Preço',
    [LostReason.distance]: 'Distância',
    [LostReason.chooseOther]: 'Escolheu outro profissional',
    [LostReason.noLongerNeeded]: 'Não precisa mais',
    [LostReason.wrongNumber]: 'Número errado',
    [LostReason.other]: 'Outro',
  },
  [Locale.enUS]: {},
});

export const ConsentKindLabel: Record<ConsentKind, string> = defineMessages({
  [Locale.ptBR]: {
    [ConsentKind.optIn]: 'Aceitou receber',
    [ConsentKind.optOut]: 'Pediu para parar',
  },
  [Locale.enUS]: {},
});

export const ConsentCategoryLabel: Record<ConsentCategory, string> = defineMessages({
  [Locale.ptBR]: {
    [ConsentCategory.service]: 'atendimento',
    [ConsentCategory.marketing]: 'novidades e lembretes de retorno',
    [ConsentCategory.all]: 'todas as mensagens',
  },
  [Locale.enUS]: {},
});

export const ConsentSourceLabel: Record<ConsentSource, string> = defineMessages({
  [Locale.ptBR]: {
    [ConsentSource.patientMessage]: 'Mensagem do paciente',
    [ConsentSource.ownerPanel]: 'Painel',
    [ConsentSource.backfill]: 'Histórico anterior',
    [ConsentSource.form]: 'Formulário',
    [ConsentSource.ownerImport]: 'Importação do profissional',
  },
  [Locale.enUS]: {},
});

export const AppointmentStatusLabel: Record<string, string> = defineMessages({
  [Locale.ptBR]: {
    scheduled: 'Agendado',
    confirmed: 'Confirmado',
    cancelled: 'Cancelado',
    completed: 'Compareceu',
    no_show: 'Faltou',
  },
  [Locale.enUS]: {},
});

const PastUnmarkedLabel = defineMessages({
  [Locale.ptBR]: { text: 'Já passou' },
  [Locale.enUS]: {},
});

const OPEN_STATUSES = new Set(['scheduled', 'confirmed']);
const MARKED_STATUSES = new Set(['completed', 'no_show']);

/** Presence can be marked once the start has passed (or corrected after a mark). */
export function canMarkAttendance(
  appointment: { startsAt: string; status: string },
  now = new Date(),
): boolean {
  const started = Date.parse(appointment.startsAt) <= now.getTime();
  const markable = OPEN_STATUSES.has(appointment.status) || MARKED_STATUSES.has(appointment.status);
  return started && markable;
}

/**
 * The one status line for an appointment, in Agenda, Clientes and Início. A past one nobody
 * marked only says it passed: the "Compareceu/Faltou" buttons next to it (or in "Veio ou
 * faltou?" on Início) already ask the question.
 */
export function appointmentStateLabel(
  appointment: { startsAt: string; status: string },
  now = new Date(),
): string {
  if (OPEN_STATUSES.has(appointment.status) && canMarkAttendance(appointment, now)) {
    return PastUnmarkedLabel.text;
  }
  return AppointmentStatusLabel[appointment.status] ?? appointment.status;
}
