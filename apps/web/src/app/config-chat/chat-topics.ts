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
import { AGENDA_TEMPLATES } from './templates/agenda-templates';
import { BUSINESS_TEMPLATES } from './templates/business-templates';
import { CHARGE_TEMPLATES } from './templates/charge-templates';
import { CLIENT_TEMPLATES } from './templates/client-templates';
import { HOURS_TEMPLATES } from './templates/hours-templates';
import { MANNER_TEMPLATES } from './templates/manner-templates';
import { MESSAGE_TEMPLATES } from './templates/message-templates';
import { SERVICE_TEMPLATES } from './templates/service-templates';
import { TALK_TEMPLATES } from './templates/talk-templates';
import type { Template } from './templates/template-types';

// H-285, H-291: what the chat does, by subject: templates to fill, and the questions and requests
// that need the owner's words. pt-BR; ending in a space, the owner completes it in the field.

export interface ChatTopic {
  id: string;
  title: string;
  icon: LucideIcon;
  /** H-291: filled in a form and turned into the card without a model. */
  templates?: readonly Template[];
  /** What is asked in the owner's words. */
  prompts: readonly string[];
}

export const CHAT_TOPICS: readonly ChatTopic[] = [
  {
    id: 'agenda',
    title: 'Agenda',
    icon: CalendarDays,
    templates: AGENDA_TEMPLATES,
    prompts: ['Quem vem hoje?', 'Que horários tenho livres amanhã?'],
  },
  {
    id: 'talks',
    title: 'Conversas',
    icon: MessageCircle,
    templates: TALK_TEMPLATES,
    prompts: ['Quem está esperando resposta?'],
  },
  {
    id: 'charges',
    title: 'Cobranças e pacotes',
    icon: Banknote,
    templates: CHARGE_TEMPLATES,
    prompts: ['Quem está me devendo?', 'Quantas sessões ainda tem '],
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
    templates: MANNER_TEMPLATES,
    prompts: ['Quero respostas mais curtas', 'O assistente errou nisto: '],
  },
  {
    id: 'clients',
    title: 'Clientes',
    icon: Users,
    templates: CLIENT_TEMPLATES,
    prompts: ['Já são meus clientes: ', 'Prefere ser atendido de manhã: '],
  },
  {
    id: 'business',
    title: 'Dados do consultório',
    icon: Store,
    templates: BUSINESS_TEMPLATES,
    prompts: ['O endereço agora é ', 'Atendo convênio: '],
  },
];

/** H-291: "Mudar pelo chat" opens the menu at the subject of the screen. */
export const SCREEN_TOPIC: Readonly<Record<string, string>> = {
  [Route.clinicServices]: 'services',
  [Route.clinicPackages]: 'services',
  [Route.clinicDiscounts]: 'services',
  [Route.clinicHours]: 'hours',
  [Route.clinicDates]: 'hours',
  [Route.growth]: 'messages',
  [Route.clinicAddress]: 'business',
  [Route.clinicBusiness]: 'business',
  [Route.clinicArea]: 'business',
  [Route.clinicPayments]: 'business',
  [Route.tone]: 'manner',
  [Route.knowledge]: 'manner',
  [Route.assistantPlaybook]: 'manner',
  [Route.assistantAutonomy]: 'manner',
  [Route.assistantPrereg]: 'manner',
  [Route.assistantOutside]: 'manner',
  [Route.accountNotifications]: 'agenda',
  [Route.customers]: 'clients',
  [Route.agenda]: 'agenda',
  [Route.conversations]: 'talks',
  [Route.clinicReceivables]: 'charges',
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
