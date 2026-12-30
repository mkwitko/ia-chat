import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-212: the text editor of one automatic message (pt-BR, for the professional).

export const AutoMessageCopy = defineMessages({
  [Locale.ptBR]: {
    buttons: (titles: readonly string[]) =>
      `Com ${titles.length === 1 ? 'o botão' : 'os botões'} ${titles.join(' e ')}.`,
    editText: 'Editar texto',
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
    editor: {
      back: 'Voltar',
      label: 'Texto da mensagem',
      hint: 'Use linhas curtas e, no máximo, um ou dois emojis. *Assim* deixa em negrito. Sem links.',
      chips: 'Toque para colocar no texto',
      chipHelp: 'O sistema troca cada item pelo dado do cliente na hora de enviar.',
      preview: 'Como o cliente vê',
      systemLines: 'O que aparece no fim e não está no seu texto, o sistema acrescenta sozinho.',
      confirmLine:
        'Para trocar “Responda CONFIRMAR”, escreva no texto como o cliente deve confirmar.',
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
