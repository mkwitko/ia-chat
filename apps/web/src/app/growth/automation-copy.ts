// Panel copy in pt-BR for the automations hub (owner, 03/12/2026: "podemos evoluir mais aqui"):
// every message the assistant sends on its own, one card each.

import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const days = (count: number) => (count === 1 ? '1 dia' : `${String(count)} dias`);
const hours = (count: number) => (count === 1 ? '1 hora' : `${String(count)} horas`);

export const AutomationCopy = defineMessages({
  [Locale.ptBR]: {
    intro:
      'O que o assistente manda sozinho, na ordem em que o cliente recebe. Toque em uma mensagem para ver e mudar o texto.',
    groups: {
      booking: 'Quando ele marca',
      before: 'Antes do atendimento',
      after: 'Depois do atendimento',
      comeBack: 'Para trazer clientes',
    },
    reminders: {
      toggle: 'Lembretes',
      on: 'Ligados',
      off: 'Desligados',
      none: 'Nenhum lembrete escolhido. O cliente não é lembrado do horário.',
      choose: 'Escolher quando os lembretes saem',
      chooseHint: 'Até três, de 1 semana a 1 hora antes.',
      screen: 'Quando os lembretes saem',
    },
    locked: (count: number) =>
      count === 1 ? '1 mensagem em outros planos' : `${String(count)} mensagens em outros planos`,
    rules:
      'Quem responde PARAR não recebe mais nenhuma delas. Em conversa que você assumiu, só saem a confirmação e os lembretes.',
    seePlans: 'Ver planos',
    planTag: (plan: string) => `Plano ${plan}`,
    on: 'Ligada',
    off: 'Desligada',
    needsApproval: 'Falta confirmar o texto. Até lá, nada sai.',
    needsLink: 'Falta o link de avaliação do Google. Até lá, nada sai.',
    back: 'Mensagens automáticas',
    page: {
      inside: 'Se ele escreveu nas últimas 24 horas',
      outside: 'Se faz mais de 24 horas que ele não escreve',
      insideHint: 'Sai o seu texto. A mudança vale na hora.',
      outsideHint: 'O WhatsApp só aceita um texto aprovado por ele. Mudou, passa por análise.',
      notSent: 'Nesse caso esta mensagem não sai.',
      example: 'O cliente lê (dados de exemplo)',
      setup: 'Mudar quando sai e outros ajustes',
      confirmed: 'Texto para quem já confirmou',
      confirmedHint: 'Só lembra do horário, sem pedir para confirmar de novo.',
      firstOnly: 'Quem marca em cima da hora e só recebe este lembrete recebe o texto do primeiro.',
      seePlan: (plan: string) => `Esta mensagem faz parte do plano ${plan}.`,
    },
    items: {
      confirmation: { title: 'Confirmação do agendamento', when: 'Logo depois de marcar' },
      anamnesisLink: {
        title: 'Convite para a anamnese',
        when: 'Depois do primeiro agendamento',
        onlyLink: 'Só quando você manda o link',
        needsQuestions: 'Falta escolher as perguntas. Até lá, nada sai.',
      },
      reminder: {
        title: (when: string) => `Lembrete ${when}`,
        when: 'Pede para o cliente confirmar',
      },
      reminderNear: {
        title: (labels: readonly string[]) => `Lembrete ${labels.join(' e ')}`,
        when: 'Só lembra que o horário está chegando',
      },
      riskReminder: {
        title: 'Lembrete extra para quem costuma faltar',
        when: '2 dias antes, para primeira consulta, quem já faltou ou marcou com mais de 7 dias',
      },
      followUp: {
        title: 'Retomar quem não marcou',
        when: (count: number) => `${days(count)} depois, sem resposta`,
      },
      noShow: { title: 'Mensagem depois de uma falta', when: 'Quando você marca “Faltou”' },
      reviewRequest: {
        title: 'Pedir avaliação',
        when: (count: number) => `${hours(count)} depois do “Compareceu”`,
      },
      satisfaction: { title: 'Pesquisa de satisfação', when: 'Depois do “Compareceu”' },
      returnAlert: {
        title: 'Lembrar de voltar',
        when: (count: number) => `${days(count)} depois do último atendimento`,
      },
      waitlistOffer: { title: 'Vaga da lista de espera', when: 'Quando alguém desmarca' },
      reactivation: {
        title: 'Convite para quem sumiu',
        when: 'Só quando você escolhe quem convidar',
      },
    },
  },
  [Locale.enUS]: {},
});
