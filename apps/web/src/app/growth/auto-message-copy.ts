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
    },
    placeholderLabels: {
      nome: 'Nome do cliente',
      servico: 'Serviço',
      data: 'Data',
      hora: 'Hora',
      local: 'Local',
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
      invalid: {
        empty: 'Escreva alguma coisa antes de salvar.',
        too_long: 'O texto está longo demais. Deixe até 600 letras.',
        link: 'Não coloque links ou endereços de site no texto.',
        placeholder: 'Tem um item entre chaves que esta mensagem não usa. Use só os botões acima.',
      },
    },
  },
  [Locale.enUS]: {},
});

export const MAX_AUTO_TEXT = 600;
