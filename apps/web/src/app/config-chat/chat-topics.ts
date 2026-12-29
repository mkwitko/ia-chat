import {
  Banknote,
  CalendarDays,
  ChartColumn,
  Clock,
  ListChecks,
  MessageCircle,
  Send,
  Sparkles,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Route } from '@/routes';
import { HOURS_TEMPLATES } from './templates/hours-templates';
import { MESSAGE_TEMPLATES } from './templates/message-templates';
import { SERVICE_TEMPLATES } from './templates/service-templates';
import type { Template } from './templates/template-types';

// H-285: what the chat does, as ready sentences by subject, and the sentence each settings screen
// starts with. pt-BR; ending in a space, the owner completes it in the field.

export interface ChatTopic {
  id: string;
  title: string;
  icon: LucideIcon;
  /** H-291: filled in a form and turned into the card without a model. */
  templates?: readonly Template[];
  /** What is asked in the owner's words. */
  prompts: readonly string[];
}

const NEVER = 'O assistente não deve ';
const WHEN = 'Quando perguntarem ';
const ADDRESS = 'O endereço agora é ';
const PAYMENT = 'Aceito pagamento em ';
const BOOK = 'Marque um horário para ';
const EXAMPLE = 'Eu escrevo assim: ';
const CLIENTS = 'Já são meus clientes: ';

const REPLY = 'Fale para ';
const CHARGE = 'Cobre ';

export const CHAT_TOPICS: readonly ChatTopic[] = [
  {
    id: 'agenda',
    title: 'Agenda',
    icon: CalendarDays,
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
    id: 'talks',
    title: 'Conversas',
    icon: MessageCircle,
    prompts: [
      'Quem está esperando resposta?',
      REPLY,
      'Eu mesmo falo com ',
      'Devolva ao assistente a conversa de ',
      'É contato pessoal, não responda: ',
    ],
  },
  {
    id: 'charges',
    title: 'Cobranças e pacotes',
    icon: Banknote,
    prompts: [
      'Quem está me devendo?',
      CHARGE,
      'Cancele a cobrança de ',
      'Quantas sessões ainda tem ',
    ],
  },
  {
    id: 'results',
    title: 'Resultados',
    icon: ChartColumn,
    prompts: [
      'Como foi o mês?',
      'Quem perguntou o preço e não marcou?',
      'Qual dia tem mais atendimento?',
      'O que o assistente não soube responder?',
    ],
  },
  {
    id: 'hours',
    title: 'Horários e folgas',
    icon: Clock,
    templates: HOURS_TEMPLATES,
    prompts: ['Sábado só sob consulta'],
  },
  {
    id: 'services',
    title: 'Serviços e preços',
    icon: ListChecks,
    templates: SERVICE_TEMPLATES,
    prompts: ['Mude o nome do serviço ', 'O que a pessoa precisa levar: '],
  },
  {
    id: 'messages',
    title: 'Mensagens automáticas',
    icon: Send,
    templates: MESSAGE_TEMPLATES,
    prompts: [
      'Escreva um lembrete mais simpático',
      'Quem já é cliente deve receber outro lembrete: ',
    ],
  },
  {
    id: 'manner',
    title: 'Jeito de atender',
    icon: Sparkles,
    prompts: [
      NEVER,
      WHEN,
      EXAMPLE,
      'Quero respostas mais curtas',
      'Quero que ele se apresente como ',
    ],
  },
  {
    id: 'clients',
    title: 'Clientes',
    icon: Users,
    prompts: [
      CLIENTS,
      'Prefere ser atendido de manhã: ',
      'Comprou um pacote: ',
      'Usou uma sessão do pacote: ',
      'Coloque a etiqueta ',
    ],
  },
  {
    id: 'business',
    title: 'Dados do consultório',
    icon: Store,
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
  [Route.clinicAddress]: ADDRESS,
  [Route.clinicBusiness]: 'Nos dados do consultório, mude ',
  [Route.clinicArea]: 'Quem eu atendo: ',
  [Route.clinicPayments]: PAYMENT,
  [Route.tone]: 'O jeito de falar deve ser ',
  [Route.knowledge]: WHEN,
  [Route.assistantPlaybook]: NEVER,
  [Route.assistantAutonomy]: 'Quero que o assistente ',
  [Route.assistantPrereg]: 'A quem é novo, pergunte ',
  [Route.accountNotifications]: 'Mude a hora do resumo para ',
  [Route.customers]: CLIENTS,
  [Route.agenda]: BOOK,
  [Route.conversations]: REPLY,
  [Route.clinicReceivables]: CHARGE,
};

/** H-291: the screens whose subject has templates open the menu there, with nothing to write. */
export const SCREEN_TOPIC: Readonly<Record<string, string>> = {
  [Route.clinicServices]: 'services',
  [Route.clinicPackages]: 'services',
  [Route.clinicDiscounts]: 'services',
  [Route.clinicHours]: 'hours',
  [Route.clinicDates]: 'hours',
  [Route.growth]: 'messages',
};

/** What usually comes after a change: the first one that fits is offered. */
const AFTER: Readonly<Record<string, string>> = {
  client_mark:
    'Quem já é cliente também pode receber um lembrete diferente. É só me dizer o texto.',
  client_package: 'Quando a pessoa vier, marque "Compareceu" e a sessão desconta sozinha.',
  visit_cancel: 'A pessoa não recebe aviso do cancelamento. Vale falar com ela.',
  charge_add: 'O link para pagar está em Recebimentos, pronto para copiar e mandar.',
  talk_take: 'O assistente não responde essa pessoa até você devolver a conversa.',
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
