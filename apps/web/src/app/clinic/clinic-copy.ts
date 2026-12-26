// Panel copy in pt-BR for "Meu consultório" (owner, 26/11/2026): a summary of topics, each one
// opening a short editor. Written for someone who never used software like this.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { formatCents } from '@/lib/money';

const TITLE = 'Meu consultório';

export const ClinicCopy = defineMessages({
  [Locale.ptBR]: {
    title: TITLE,
    intro: 'O que o assistente sabe sobre o seu consultório. Toque num item para mudar.',
    back: TITLE,
    business: 'Nome e apresentação',
    area: 'Sua área',
    areaIntro:
      'A principal e as outras em que você atende. O assistente usa para explicar o que você faz.',
    noArea: 'Falta escolher',
    areaValue: (main: string, others: number) =>
      others === 0 ? main : `${main} e mais ${String(others)}`,
    find: 'Buscar meus dados no site, Google ou Instagram',
    findHint: 'Lê o endereço, serviços e horários para você conferir.',
    findIntro: 'Cole o link ou o texto. Você confere tudo antes de salvar.',
    services: 'Serviços e preços',
    hours: 'Horários',
    address: 'Endereço',
    team: 'Quem atende',
    payments: 'Pagamento e desmarcação',
    calendar: 'Google Agenda',
    whatsapp: 'WhatsApp',
    missing: 'Falta preencher',
    loadFailed: 'Não conseguimos carregar agora. Toque para abrir.',
    noDescription: 'Falta contar o que você faz',
    noServices: 'Nenhum serviço ainda',
    serviceCount: (count: number) => (count === 1 ? '1 serviço' : `${String(count)} serviços`),
    packageCount: (count: number) => (count === 1 ? '1 pacote' : `${String(count)} pacotes`),
    noHours: 'Nenhum horário ainda',
    noAddress: 'Nenhum endereço ainda',
    moreAddresses: (count: number) => (count === 1 ? ' e mais 1' : ` e mais ${String(count)}`),
    professionalCount: (count: number) => `${String(count)} profissionais`,
    noPayments: 'Falta dizer como você recebe',
    noticeAnytime: 'desmarca a qualquer hora',
    notice: (amount: string) => `desmarca até ${amount} antes`,
    hoursAmount: (hours: number) => `${String(hours)}h`,
    minutesAmount: (minutes: number) => `${String(minutes)} min`,
    listJoin: ', ',
    connected: 'Conectado',
    connectedTo: (name: string) => `Conectado: ${name}`,
    notConnected: 'Não conectado',
    reconnect: 'A conexão caiu. Conecte de novo',
    chooseCalendar: 'Falta escolher a agenda',
    whatsappPending: 'Falta concluir a conexão',
    daysJoin: ' e ',
    daysRange: (first: string, last: string) => `${first} a ${last}`,
    hoursRange: (start: string, end: string) => `${start}–${end}`,
  },
  [Locale.enUS]: {},
});

export const StatusCopy = defineMessages({
  [Locale.ptBR]: {
    done: 'Feito',
    todo: 'Falta configurar',
    optional: 'Opcional',
    edit: 'Editar',
    setUp: 'Configurar',
    open: 'Abrir',
    test: 'Testar',
  },
  [Locale.enUS]: {},
});

/** Short weekday names, Sunday first like `availability_rules.weekday`. */
export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export const EditorCopy = defineMessages({
  [Locale.ptBR]: {
    moreOptions: 'Mais opções',
    back: 'Voltar',
    businessIntro: 'O assistente usa isto para se apresentar aos pacientes.',
    servicesIntro: 'O assistente só informa o que está aqui, com o valor exato.',
    packagesHeading: 'Pacotes',
    packagesIntro: 'Várias sessões vendidas juntas, com um valor só. Opcional.',
    hoursIntro: 'Os dias e horas em que você atende. O assistente só marca dentro deles.',
    timeOff: 'Folgas e férias',
    timeOffIntro:
      'Feriados, compromissos e viagens. O assistente não oferece horários nesses dias.',
    timeOffRow: 'Feriados, compromissos e viagens',
    noPackages: 'Nenhum ainda. Opcional.',
    proServices: 'Quem faz cada serviço',
    proServicesRow: 'Os serviços de cada profissional',
    addressIntro: 'O assistente manda o endereço a quem marcar. O primeiro é o principal.',
    teamIntro: 'Quem atende os pacientes. Cada um tem os próprios horários.',
    paymentsIntro: 'O assistente conta isto a quem perguntar.',
    calendarIntro: 'Opcional. Com ele, o assistente vê seus compromissos e não marca por cima.',
    whatsappIntro: 'O número em que o assistente conversa com os pacientes.',
    qrHeading: 'Outra forma de conectar',
  },
  [Locale.enUS]: {},
});

/** The card that turns the assistant on once the setup is done (owner, 03/12/2026). */
const TURN_ON = 'Ligar o assistente';

export const ActivateCopy = defineMessages({
  [Locale.ptBR]: {
    title: TURN_ON,
    ready: 'Tudo configurado. Ao ligar, ele começa a sugerir respostas para você aprovar.',
    notReady:
      'Termine os itens marcados “Falta configurar” e o que aparece em “Confira sua configuração” para poder ligar.',
    firstMonth: (cents: number, percent: number) => {
      const discount = percent > 0 ? ` (com ${String(percent)}% de desconto da indicação)` : '';
      return `Ao ligar, cobramos o primeiro mês: ${formatCents(cents)}${discount}. O assistente começa a atender assim que o pagamento for confirmado.`;
    },
    trial: (days: number, conversations: number) =>
      `Ao ligar, começam os seus ${String(days)} dias grátis, com até ${String(conversations)} conversas. Sem cartão: você escolhe o plano depois.`,
    trialDone: 'Pronto. O assistente está ligado e o seu teste grátis começou.',
    feeOpen:
      'Falta o pagamento da 1ª parcela da taxa de implantação. Assim que ele for confirmado, você pode ligar.',
    needsPlan: 'Escolha o plano em Conta › Assinatura para poder ligar.',
    action: TURN_ON,
    done: 'Pronto. A fatura do primeiro mês chega por e-mail e fica em Assinatura; paga, o assistente começa a atender.',
    needsWhatsapp: 'Conecte o WhatsApp antes de ligar o assistente.',
    needsHours: 'Cadastre os horários de atendimento antes de ligar o assistente.',
    needsService: 'Cadastre pelo menos um serviço que o paciente possa marcar antes de ligar.',
    needsPerformer:
      'Há um serviço sem ninguém para atender. Escolha quem faz cada serviço antes de ligar.',
    needsDocument: 'Informe o CPF ou CNPJ em Conta › Assinatura antes de ligar.',
    billingOff: 'A cobrança ainda não está disponível nesta conta. Fale com o suporte.',
    billingFailed:
      'Não conseguimos gerar a cobrança do primeiro mês agora. Tente de novo em instantes.',
    forbidden: 'Só o dono da conta pode ligar o assistente, porque isso gera a cobrança.',
  },
  [Locale.enUS]: {},
});
