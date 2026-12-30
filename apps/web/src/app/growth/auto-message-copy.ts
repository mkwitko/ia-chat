import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-212: the text editor of one automatic message and the 24 h explanation (pt-BR, for the professional).

const ONLY_INSIDE = 'Não sai depois de 24 horas: só vai dentro do prazo.';

export const AutoMessageCopy = defineMessages({
  [Locale.ptBR]: {
    window: {
      heading: 'Como funciona o prazo de 24 horas',
      text: 'O WhatsApp só deixa mandar texto livre até 24 horas depois da última mensagem do cliente. Dentro desse prazo sai o seu texto, com botões. Fora dele, o WhatsApp exige um modelo aprovado: sai o texto padrão do sistema, e os lembretes continuam funcionando.',
    },
    inside: 'Dentro das 24 horas',
    insideOwn: 'sai o seu texto',
    insideDefault: 'sai o texto padrão',
    outside: 'Fora das 24 horas',
    outsideStandard: 'sai o modelo padrão aprovado pelo WhatsApp',
    outsideNone: 'não sai: só vai dentro das 24 horas',
    buttons: (titles: readonly string[]) => `Botões: ${titles.join(' e ')}`,
    editText: 'Editar texto',
    editTextOf: (label: string) => `Editar texto: ${label}`,
    labels: {
      confirmation: 'Confirmação',
      reminder: 'Lembrete',
      riskReminder: 'Lembrete reforçado',
      reminderNear: 'Lembrete de última hora',
      returnAlert: 'Lembrar de voltar',
      satisfaction: 'Pesquisa de satisfação',
      noShow: 'Mensagem depois de uma falta',
      reviewRequest: 'Pedido de avaliação',
      waitlistOffer: 'Vaga da lista de espera',
      anamnesisLink: 'Convite para a anamnese',
      reactivation: 'Convite para quem sumiu',
      confirmationReturning: 'Confirmação para quem já é cliente',
      reminderReturning: 'Lembrete para quem já é cliente',
      riskReminderReturning: 'Lembrete reforçado para quem já é cliente',
      reminderNearReturning: 'Lembrete de última hora para quem já é cliente',
    },
    placeholderLabels: {
      nome: 'Nome do cliente',
      servico: 'Serviço',
      data: 'Data',
      hora: 'Hora',
      local: 'Endereço e como chegar',
      endereco: 'Só o endereço',
      consultorio: 'Nome do consultório',
    },
    after24: {
      title: 'Mensagens depois de 24 horas',
      intro:
        'Estas são as versões que o WhatsApp envia quando já passaram 24 horas da última mensagem do cliente. São modelos que o WhatsApp precisa aprovar. Você pode mudar o texto: ele vai para análise e, enquanto isso, continua saindo a versão aprovada.',
      see: 'Ver a versão de depois de 24 h',
      example: 'Como o cliente recebe',
      buttonsNote: (titles: readonly string[]) =>
        `Com “Lembrete com botões” ligado, vai com os botões ${titles.join(' e ')}.`,
      when: {
        confirmation: 'Sai logo depois de marcar.',
        reminder: 'Sai antes do horário, no prazo que você escolheu.',
        riskReminder: 'Sai como reforço para quem ainda não confirmou.',
        reminderNear: ONLY_INSIDE,
        returnAlert: 'Sai no prazo escolhido depois do último atendimento.',
        satisfaction: ONLY_INSIDE,
        noShow: ONLY_INSIDE,
        reviewRequest: ONLY_INSIDE,
        waitlistOffer: ONLY_INSIDE,
        anamnesisLink: ONLY_INSIDE,
        reactivation:
          'Sai quando você escolhe quem convidar. O WhatsApp cobra como marketing. Só sai depois que o texto é aprovado.',
      } as const,
    },
    editor: {
      back: 'Voltar às mensagens',
      label: 'Texto da mensagem',
      hint: 'Use linhas curtas e, no máximo, um ou dois emojis. *Assim* deixa em negrito. Sem links.',
      chips: 'Toque para colocar no texto',
      chipHelp: 'O sistema troca cada item pelo dado do cliente na hora de enviar.',
      preview: 'Como o cliente vê',
      outsideLabel: 'Fora das 24 horas o WhatsApp envia este modelo padrão',
      systemLines: 'Estas linhas o sistema acrescenta sozinho e você não edita.',
      save: 'Salvar texto',
      reset: 'Voltar ao texto padrão',
      returning: {
        row: 'Texto para quem já é cliente',
        same: 'Hoje recebe o mesmo texto. Toque para escrever outro.',
        own: 'Recebe um texto próprio.',
        who: 'Vai para quem já foi atendido aqui e para quem você marcou como “Já é meu cliente” na ficha. Os outros continuam com o texto comum.',
        outside:
          'Depois de 24 horas sai o modelo aprovado pelo WhatsApp. Se este texto não usar “Endereço e como chegar”, o modelo também vai só com o endereço.',
        reset: 'Usar o mesmo texto de todos',
      },
      invalid: {
        empty: 'Escreva alguma coisa antes de salvar.',
        too_long: 'O texto está longo demais. Deixe até 600 letras.',
        link: 'Não coloque links ou endereços de site no texto.',
        placeholder: 'Tem um item entre chaves que esta mensagem não usa. Use só os botões acima.',
        missing: 'O texto precisa dizer a data e a hora da vaga. Use os botões Data e Hora.',
      },
    },
  },
  [Locale.enUS]: {},
});

export const MAX_AUTO_TEXT = 600;
