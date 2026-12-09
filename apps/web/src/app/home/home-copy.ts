// Início (RN-56): second person, "assistente" never "bot", plain words.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const SERVICE_LABEL = 'Situação do atendimento';

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : many.replace('#', String(count));

export const HomeCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Início',
    greeting: { morning: 'Bom dia', afternoon: 'Boa tarde', evening: 'Boa noite' },
    greet: (hello: string, name: string | undefined) => (name ? `${hello}, ${name}` : hello),
    setup: {
      title: 'Vamos deixar seu assistente pronto',
      body: (left: number) =>
        plural(
          left,
          'Falta 1 passo para ele começar a atender seus pacientes no WhatsApp.',
          'Faltam # passos para ele começar a atender seus pacientes no WhatsApp.',
        ),
      progress: (done: number, total: number) => `${String(done)} de ${String(total)} feitos`,
      progressLabel: 'Passos feitos',
      listLabel: 'O que falta para começar',
      done: 'Feito',
      help: 'Nossa equipe faz isso com você. Ficou com dúvida? Fale com a gente pela Ajuda.',
      steps: {
        whatsapp: 'Conectar o WhatsApp',
        services: 'Cadastrar seus serviços',
        hours: 'Definir seus horários',
        plan: 'Escolher o plano',
        activate: 'Ligar o assistente',
      },
    },
    dashboard: {
      label: 'Seus números',
      conversations: 'Conversas no mês',
      booked: 'Agendamentos feitos',
      noShowTitle: 'Faltas',
      firstResponse: 'Primeira resposta',
      lastMonth: (count: number) => `Mês passado: ${String(count)}`,
      noShowCounts: (part: number, total: number) =>
        `${String(part)} de ${String(total)} atendimentos marcados`,
      firstResponseNote: 'Metade das conversas é respondida mais rápido que isso.',
      sample: (count: number) =>
        plural(count, 'Só 1 conversa até agora.', 'Só # conversas até agora.'),
      chartTitle: 'Agenda: a semana que passou e a que vem',
      openAgenda: 'Abrir a agenda',
      attended: 'Vieram',
      noShow: 'Faltaram',
      open: 'Agendados',
      barLabel: (day: string, counts: { attended: number; noShow: number; open: number }) =>
        `${day}: ${String(counts.attended)} vieram, ${String(counts.noShow)} faltaram, ${String(counts.open)} agendados`,
    },
    hint: 'A primeira coisa aqui é o que precisa de você agora.',
    loadFailed: 'Não conseguimos carregar o início.',
    loadFailedHint: 'Confira a internet e tente de novo.',
    empty: {
      title: 'Seu consultório começa aqui',
      body: 'Quando os pacientes mandarem mensagem no seu WhatsApp, você vê aqui o que precisa de você e quem vem hoje. Enquanto isso, converse com o assistente como se fosse um paciente.',
    },
    status: {
      label: SERVICE_LABEL,
      tipTitle: 'Sugestão para melhorar o atendimento',
      tipLabel: 'Sugestão:',
      okTitle: 'Tudo funcionando',
    },
    next: {
      label: 'Próxima coisa a fazer',
      openConversation: 'Abrir a conversa',
      more: (count: number) =>
        plural(count, 'Mais 1 espera você, logo abaixo.', 'Mais # esperam você, logo abaixo.'),
    },
    othersHeading: 'Outras coisas esperando você',
    serviceHeading: SERVICE_LABEL,
    allClear: 'Nada esperando por você agora.',
    drafts: (count: number) =>
      plural(count, '1 resposta esperando sua aprovação', '# respostas esperando sua aprovação'),
    unanswered: (count: number) =>
      plural(
        count,
        '1 pergunta que o assistente não soube responder',
        '# perguntas que o assistente não soube responder',
      ),
    toConfirm: (count: number) =>
      plural(
        count,
        '1 atendimento nos próximos 2 dias ainda sem confirmação',
        '# atendimentos nos próximos 2 dias ainda sem confirmação',
      ),
    notBooked: (count: number) =>
      plural(count, '1 pessoa conversou e não agendou', '# pessoas conversaram e não agendaram'),
    toMarkHeading: 'Veio ou faltou?',
    allCame: 'Todos compareceram',
    allCameTitle: (count: number) =>
      plural(
        count,
        'Marcar 1 atendimento como “Compareceu”?',
        'Marcar os # atendimentos como “Compareceu”?',
      ),
    allCameBody:
      'Se alguém faltou, toque em Voltar e marque um por um. Depois, só dá para corrigir na ficha de cada cliente.',
    ending: (count: number) =>
      plural(count, '1 cliente com o pacote no fim', '# clientes com o pacote no fim'),
    unhappy: (name: string) => `${name} disse que o atendimento poderia melhorar`,
    unhappyHint: 'Só você vê. Abra a conversa se quiser falar com o cliente.',
    unhappySeen: 'Visto',
    todayHeading: 'Hoje',
    todayEmpty: 'Ninguém marcado para hoje.',
    seeAgenda: 'Ver a agenda',
    noPatient: 'Paciente sem nome',
    seeResults: 'Ver como foi o mês',
  },
  [Locale.enUS]: {},
});
