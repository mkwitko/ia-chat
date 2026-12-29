// Panel copy in pt-BR for the automations hub (owner, 03/12/2026: "podemos evoluir mais aqui"):
// every message the assistant sends on its own, one card each.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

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
    on: 'Ligada',
    off: 'Desligada',
    needsApproval: 'Falta confirmar o texto. Até lá, nada sai.',
    needsLink: 'Falta o link de avaliação do Google. Até lá, nada sai.',
    back: 'Mensagens automáticas',
    items: {
      confirmation: { title: 'Confirmação do agendamento', when: 'Logo depois de marcar' },
      anamnesis: {
        title: 'Convite para a anamnese',
        when: 'Depois do primeiro agendamento',
        onlyLink: 'Só quando você manda o link',
        needsQuestions: 'Falta escolher as perguntas. Toque em “Editar”.',
      },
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
      satisfaction: { title: 'Pesquisa de satisfação', when: 'Depois do “Compareceu”' },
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
  },
  [Locale.enUS]: {},
});
