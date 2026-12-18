// Panel copy in pt-BR (RN-56): second person, no software jargon, "assistente" never "bot".

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Route } from './routes';

export const PRODUCT_NAME = 'Consultório Aberto';

export const LoginCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Entrar',
    subtitle: 'Acompanhe as conversas e a agenda do seu consultório.',
    email: 'E-mail',
    password: 'Senha',
    submit: 'Entrar',
    submitting: 'Entrando…',
    google: 'Entrar com o Google',
    divider: 'ou',
    invalid: 'E-mail ou senha incorretos. Confira e tente de novo.',
    unverified: 'Confirme seu e-mail antes de entrar. Enviamos o link para a sua caixa de entrada.',
    offline: 'Sem conexão com a internet. Confira o sinal e tente de novo.',
    generic: 'Não conseguimos entrar agora. Tente de novo em alguns minutos.',
  },
  [Locale.enUS]: {},
});

const CLINIC = 'Meu consultório';

export const PasswordCopy = defineMessages({
  [Locale.ptBR]: { show: 'Mostrar senha', hide: 'Ocultar senha' },
  [Locale.enUS]: {},
});

export const NavCopy = defineMessages({
  [Locale.ptBR]: {
    home: 'Início',
    customers: 'Clientes',
    conversations: 'Conversas',
    agenda: 'Agenda',
    results: 'Resultados',
    clinic: CLINIC,
    lockedInSetup: 'Fica disponível quando você terminar a configuração.',
    more: 'Mais',
    settings: 'Mais',
    label: 'Navegação principal',
    collapse: 'Recolher o menu',
    expand: 'Abrir o menu',
  },
  [Locale.enUS]: {},
});

export const EmptyCopy = defineMessages({
  [Locale.ptBR]: {
    conversations: {
      title: 'Nenhuma conversa ainda',
      body: 'Quando um paciente mandar mensagem no seu WhatsApp, a conversa aparece aqui. Antes disso, teste o assistente no simulador.',
    },
  },
  [Locale.enUS]: {},
});

export const MoreCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Mais',
    results: { label: 'Resultados', hint: 'Conversas, agendamentos e faltas do mês' },
    /** The settings, at most five entries (owner, 26/11/2026). */
    items: [
      {
        label: CLINIC,
        hint: 'Serviços, horários, endereço e WhatsApp',
        to: Route.clinic,
      },
      { label: 'Assistente', hint: 'Como ele responde e o que ele sabe', to: Route.assistant },
      { label: 'Quem acessa o painel', hint: 'Convidar e tirar acessos', to: Route.team },
      { label: 'Conta', hint: 'Plano, assinatura e avisos', to: Route.account },
      { label: 'Ajuda', hint: 'Dúvidas e conversa com a gente', to: Route.support },
    ],
    signOut: 'Sair',
  },
  [Locale.enUS]: {},
});

export const AlertCopy = defineMessages({
  [Locale.ptBR]: {
    whatsappDisconnected: 'WhatsApp desconectado. Seus pacientes não estão sendo respondidos.',
    reconnect: 'Reconectar',
    // H-183: the courtesy plan is about to end; "date" is dd/mm.
    planEnds: (date: string) =>
      `Seu plano vai até ${date}. Depois disso o assistente para de responder seus clientes.`,
    contactUs: 'Falar com a gente',
  },
  [Locale.enUS]: {},
});

export const LoadingCopy: string = defineMessages({
  [Locale.ptBR]: { text: 'Carregando…' },
  [Locale.enUS]: {},
}).text;

export const BootCopy = defineMessages({
  [Locale.ptBR]: {
    stalled: 'Está demorando mais que o normal para abrir. Confira a sua internet.',
    retry: 'Tentar de novo',
  },
  [Locale.enUS]: {},
});
