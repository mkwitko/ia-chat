import { TEMPLATE_LANGUAGE, type MessageTemplate } from '../reminders/templates.ts';
import { RecoveryReason } from './recovery.ts';

// JOR-05 (H-130): the suggested text per reason. None goes out until the owner saves it (saving
// is approving, like H-44). No time and no price: the assistant offers those in its reply.

export const RECOVERY_DEFAULT_TEXTS: Readonly<Record<RecoveryReason, string>> = {
  [RecoveryReason.askedPrice]:
    'Oi! Você perguntou sobre os valores e a conversa parou por aqui. Ficou alguma dúvida? Se quiser, eu já vejo um horário para você.',
  [RecoveryReason.slotsNotChosen]:
    'Oi! Mandei alguns horários e nenhum foi escolhido. Quer que eu procure outro dia ou período que fique melhor para você?',
  [RecoveryReason.bookingUnfinished]:
    'Oi! Faltou pouco para fechar o seu horário. Quer que eu continue de onde paramos?',
  [RecoveryReason.cancelled]:
    'Oi! Vi que o seu horário foi cancelado. Quando quiser marcar de novo, é só me dizer um dia e um período.',
  [RecoveryReason.noShow]:
    'Oi! Sentimos sua falta no último horário. Quer marcar um novo? É só me dizer um dia e um período.',
  [RecoveryReason.packageFinished]:
    'Oi! As sessões do seu pacote terminaram. Se quiser continuar, é só me avisar que eu vejo um horário para você.',
};

/** Fictional values Meta shows the reviewer. */
const EXAMPLE = ['Ana', 'Consultório Exemplo'] as const;

/**
 * Drafts of the MARKETING templates for outside the 24 h window (spec 03). Not submitted to Meta:
 * until one is approved there, outside the window the professional is told instead (H-130).
 * {{1}} first name, {{2}} business name.
 */
export const RecoveryTemplateDrafts: Readonly<Record<RecoveryReason, MessageTemplate>> = {
  [RecoveryReason.askedPrice]: draft(
    'retomada_preco',
    'Olá, {{1}}! Aqui é do {{2}}. Ficou alguma dúvida sobre os valores? Se quiser, é só responder que vemos um horário. Para não receber mais avisos como este, responda PARAR.',
  ),
  [RecoveryReason.slotsNotChosen]: draft(
    'retomada_horarios',
    'Olá, {{1}}! Aqui é do {{2}}. Nenhum dos horários serviu? Responda com o dia e o período que ficam melhores. Para não receber mais avisos como este, responda PARAR.',
  ),
  [RecoveryReason.bookingUnfinished]: draft(
    'retomada_agendamento',
    'Olá, {{1}}! Aqui é do {{2}}. Faltou pouco para fechar o seu horário. Quer continuar? É só responder. Para não receber mais avisos como este, responda PARAR.',
  ),
  [RecoveryReason.cancelled]: draft(
    'retomada_cancelamento',
    'Olá, {{1}}! Aqui é do {{2}}. Quando quiser marcar de novo, é só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.',
  ),
  [RecoveryReason.noShow]: draft(
    'retomada_falta',
    'Olá, {{1}}! Aqui é do {{2}}. Sentimos sua falta. Quer marcar um novo horário? É só responder. Para não receber mais avisos como este, responda PARAR.',
  ),
  [RecoveryReason.packageFinished]: draft(
    'retomada_pacote',
    'Olá, {{1}}! Aqui é do {{2}}. As sessões do seu pacote terminaram. Se quiser continuar, é só responder. Para não receber mais avisos como este, responda PARAR.',
  ),
};

function draft(name: string, body: string): MessageTemplate {
  return { name, language: TEMPLATE_LANGUAGE, body, example: EXAMPLE };
}
