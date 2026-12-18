// Panel copy in pt-BR for the automations hub (owner, 03/12/2026: "podemos evoluir mais aqui"):
// every message the assistant sends on its own, one card each.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

/** Fictitious values for the previews, the same the reminders preview uses on the server. */
const EXAMPLE = {
  firstName: 'Ana',
  business: 'Espaço Vida',
  service: 'Consulta',
  date: '15/03',
  time: '14:30',
  minutes: 30,
} as const;

const days = (count: number) => (count === 1 ? '1 dia' : `${String(count)} dias`);
const hours = (count: number) => (count === 1 ? '1 hora' : `${String(count)} horas`);

export const AutomationCopy = defineMessages({
  [Locale.ptBR]: {
    intro:
      'Tudo o que o assistente manda sozinho no WhatsApp dos seus clientes. Veja quando cada uma sai e o texto que o cliente recebe.',
    rules: {
      heading: 'Em todas elas',
      items: [
        'Uma mensagem por contato, sem repetir',
        'Quem responde PARAR não recebe mais',
        'Não entra em conversa que você assumiu',
        'Fora das 24 horas do WhatsApp, avisa você em vez de enviar',
      ],
    },
    example: 'Exemplo com dados fictícios',
    edit: 'Editar',
    seePlans: 'Ver planos',
    planTag: (plan: string) => `Plano ${plan}`,
    always: 'Sempre ligada',
    on: 'Ligada',
    off: 'Desligada',
    needsApproval: 'Falta confirmar o texto. Até lá, nada sai.',
    needsLink: 'Falta o link de avaliação do Google. Até lá, nada sai.',
    back: 'Mensagens automáticas',
    items: {
      confirmation: { title: 'Confirmação do agendamento', when: 'Logo depois de marcar' },
      reminders: {
        title: 'Lembretes antes do horário',
        when: (labels: readonly string[]) =>
          labels.length === 0 ? 'Nenhum lembrete escolhido' : labels.join(', '),
      },
      followUp: {
        title: 'Retomar quem não marcou',
        when: (count: number) => `${days(count)} depois, sem resposta`,
      },
      noShow: { title: 'Mensagem depois de uma falta', when: 'Quando você marca “Faltou”' },
      review: {
        title: 'Pedir avaliação',
        when: (count: number) => `${hours(count)} depois do “Compareceu”`,
      },
      returnAlert: {
        title: 'Lembrar de voltar',
        when: (count: number) => `${days(count)} depois do último atendimento`,
      },
      waitlist: { title: 'Vaga da lista de espera', when: 'Quando alguém desmarca' },
      reactivation: {
        title: 'Convite para quem sumiu',
        when: 'Só quando você escolhe quem convidar',
      },
    },
    // Mirrors the texts the worker sends (packages/core, apps/worker), with EXAMPLE filled in.
    preview: {
      noShow: `Oi! Sentimos sua falta no horário de ${EXAMPLE.date} às ${EXAMPLE.time}. Quer remarcar? Me diga um dia e um período que fiquem bons para você.`,
      review: (link: string) =>
        `Oi! Foi um prazer te atender. Se puder, deixe uma avaliação rápida para ajudar outras pessoas a nos encontrar: ${link} Obrigado! Se preferir não receber mais mensagens, é só avisar.`,
      reviewLink: 'g.page/r/seu-link',
      returnAlert: `Olá, ${EXAMPLE.firstName}! Já faz um tempo desde o seu último atendimento de ${EXAMPLE.service} no ${EXAMPLE.business}. Que tal deixar o próximo combinado? É só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.`,
      waitlist: `Abriu um horário que você pediu: ${EXAMPLE.service} em ${EXAMPLE.date} às ${EXAMPLE.time}. Quer ficar com ele? Responda SIM em até ${String(EXAMPLE.minutes)} minutos. Ele fica com quem confirmar primeiro.`,
      reactivation: `Olá, ${EXAMPLE.firstName}! Aqui é do ${EXAMPLE.business}. Faz um tempo que não nos vemos. Se quiser voltar a agendar, é só responder esta mensagem. Para não receber mais avisos como este, responda PARAR.`,
    },
  },
  [Locale.enUS]: {},
});
