import { Route } from '@/routes';

// H-285: what the chat does, as ready sentences by subject, and the sentence each settings screen
// starts with. pt-BR; ending in a space, the owner completes it in the field.

export interface ChatTopic {
  title: string;
  prompts: readonly string[];
}

const PRICE = 'Quero mudar o preço de ';
const DAYS_OFF = 'Vou tirar folga de ';
const PACKAGE = 'Novo pacote: ';
const DISCOUNT = 'Novo desconto: ';
const NEVER = 'O assistente não deve ';
const WHEN = 'Quando perguntarem ';
const ADDRESS = 'O endereço agora é ';
const PAYMENT = 'Aceito pagamento em ';
const BOOK = 'Marque um horário para ';
const EXAMPLE = 'Eu escrevo assim: ';
const CLIENTS = 'Já são meus clientes: ';

export const CHAT_TOPICS: readonly ChatTopic[] = [
  {
    title: 'Agenda',
    prompts: [
      'Quem vem hoje?',
      'Que horários tenho livres amanhã?',
      BOOK,
      'Remarque ',
      'Cancele o horário de ',
      'Faltou hoje: ',
    ],
  },
  {
    title: 'Horários e folgas',
    prompts: ['Sexta eu paro às ', DAYS_OFF, 'Sábado só sob consulta', 'Horário só de uma data: '],
  },
  {
    title: 'Serviços e preços',
    prompts: [
      PRICE,
      'Novo serviço: nome, preço e duração: ',
      PACKAGE,
      'Mude o preço do pacote ',
      DISCOUNT,
    ],
  },
  {
    title: 'Mensagens automáticas',
    prompts: [
      'Mude o texto do lembrete para ',
      'Quem já é cliente deve receber outro lembrete: ',
      'Avise a pessoa quantas horas antes: ',
      'Ligue o pedido de avaliação',
    ],
  },
  {
    title: 'Jeito de atender',
    prompts: [
      NEVER,
      WHEN,
      EXAMPLE,
      'Quero respostas mais curtas',
      'Quero que ele se apresente como ',
    ],
  },
  {
    title: 'Clientes',
    prompts: [
      CLIENTS,
      'Prefere ser atendido de manhã: ',
      'Comprou um pacote: ',
      'Usou uma sessão do pacote: ',
      'Coloque a etiqueta ',
    ],
  },
  {
    title: 'Dados do consultório',
    prompts: [
      ADDRESS,
      'Como chegar: ',
      PAYMENT,
      'Atendo convênio: ',
      'Meu limite de gasto extra por mês é ',
    ],
  },
];

/** The chat opened from a screen starts with that screen's subject in the field. */
export const SCREEN_PROMPT: Readonly<Record<string, string>> = {
  [Route.clinicServices]: PRICE,
  [Route.clinicPackages]: PACKAGE,
  [Route.clinicDiscounts]: DISCOUNT,
  [Route.clinicHours]: 'Mude meu horário de ',
  [Route.clinicDates]: DAYS_OFF,
  [Route.clinicAddress]: ADDRESS,
  [Route.clinicBusiness]: 'Nos dados do consultório, mude ',
  [Route.clinicArea]: 'Quem eu atendo: ',
  [Route.clinicPayments]: PAYMENT,
  [Route.tone]: 'O jeito de falar deve ser ',
  [Route.knowledge]: WHEN,
  [Route.assistantPlaybook]: NEVER,
  [Route.assistantAutonomy]: 'Quero que o assistente ',
  [Route.assistantPrereg]: 'A quem é novo, pergunte ',
  [Route.growth]: 'Mude a mensagem de ',
  [Route.accountNotifications]: 'Mude a hora do resumo para ',
  [Route.customers]: CLIENTS,
  [Route.agenda]: BOOK,
};

/** What usually comes after a change: the first one that fits is offered. */
const AFTER: Readonly<Record<string, string>> = {
  client_mark:
    'Quem já é cliente também pode receber um lembrete diferente. É só me dizer o texto.',
  client_package: 'Quando a pessoa vier, marque "Compareceu" e a sessão desconta sozinha.',
  visit_cancel: 'A pessoa não recebe aviso do cancelamento. Vale falar com ela.',
  service_add: 'Quer dizer o que a pessoa precisa levar ou vestir nesse atendimento?',
  time_off: 'Se tiver outro dia sem atender, pode me dizer também.',
  faq_add: 'Tem outra pergunta que sempre fazem? Posso cadastrar.',
};
export const hintAfter = (kinds: readonly unknown[]): string | undefined =>
  kinds.map((kind) => AFTER[String(kind)]).find((hint) => hint !== undefined);

const UNFINISHED = /:? $/;
/** An unfinished sentence shows that it is the owner's to complete. */
export const promptLabel = (prompt: string): string =>
  prompt.endsWith(' ') ? prompt.replace(UNFINISHED, '…') : prompt;
