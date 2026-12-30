import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-214: editing the messages that go out after 24 hours (pt-BR, for the professional).

const REJECTED_REASONS: Record<string, string> = {
  PROMOTIONAL: 'o texto parece propaganda',
  INVALID_FORMAT: 'o formato do texto não é aceito',
  INCORRECT_CATEGORY: 'o texto não parece um aviso de serviço',
  ABUSIVE_CONTENT: 'o texto foi considerado inadequado',
  SCAM: 'o texto foi considerado suspeito',
  TAG_CONTENT_MISMATCH: 'o texto não combina com o tipo de aviso',
};

const PROBLEMS: Record<string, string> = {
  empty: 'Escreva alguma coisa antes de enviar.',
  too_long: 'O texto está longo demais. Deixe até 1000 letras.',
  starts_with_placeholder:
    'O texto não pode começar com um item entre chaves. Escreva uma palavra antes.',
  ends_with_placeholder:
    'O texto não pode terminar com um item entre chaves. Escreva uma palavra depois.',
  adjacent_placeholders: 'Há dois itens entre chaves colados. Coloque uma palavra entre eles.',
  blank_lines: 'Deixe no máximo uma linha em branco entre os parágrafos.',
  too_many_emoji: 'Muitos emojis. Use no máximo 6.',
  too_many_placeholders:
    'Tem itens entre chaves demais para o tamanho do texto. Escreva mais frases.',
  link: 'Não coloque links ou endereços de site.',
  price: 'Não coloque preços ou valores em reais.',
  unknown_placeholder:
    'Tem um item entre chaves que esta mensagem não usa. Use só os botões acima.',
};

const ERRORS: Record<string, string> = {
  template_in_review: 'Já existe uma versão em análise. Espere a resposta ou cancele o envio.',
  template_too_soon: 'Só dá para enviar um texto por hora. Tente de novo mais tarde.',
  template_duplicate:
    'Você já enviou um texto igual a este ao WhatsApp, e ele não aceita repetidos. Mude alguma palavra e envie de novo.',
  template_not_available: 'O WhatsApp oficial não está conectado.',
  whatsapp_failed: 'O WhatsApp não aceitou o envio agora. Tente de novo em alguns minutos.',
};

export const TemplateCopy = defineMessages({
  [Locale.ptBR]: {
    noTemplates:
      'Na conexão por QR code não há modelo aprovado: sai sempre o texto que você escreveu, a qualquer hora.',
    chip: {
      current: 'Aprovado, em uso',
      none: 'Falta aprovação: ainda não sai',
      pending: 'Em análise pelo WhatsApp',
      paused: 'Pausado pelo WhatsApp',
      rejected: (reason: string) => `Recusado: ${reason}`,
    },
    rejectedReasons: REJECTED_REASONS,
    problems: PROBLEMS,
    errors: ERRORS,
    rejectedFallback: 'o WhatsApp não explicou o motivo',
    newer: 'Texto novo, que você enviou',
    keepsSending: 'A versão aprovada continua sendo enviada enquanto isso.',
    edit: 'Editar texto',
    editOf: (label: string) => `Editar o texto de ${label}`,
    cancel: 'Cancelar envio',
    reset: 'Voltar ao padrão',
    send: 'Enviar para aprovação',
    close: 'Fechar',
    editor: {
      label: 'Texto depois de 24 horas',
      hint: 'Use frases curtas e só informações do agendamento. Sem links, preços ou propaganda.',
      chips: 'Toque para colocar no texto',
      preview: 'Como o cliente vai ver',
      systemLine: 'O sistema acrescenta no final, sem você precisar escrever:',
      warning:
        'O WhatsApp analisa cada texto novo, o que leva de alguns minutos a algumas horas. Texto com cara de propaganda pode ser tratado como marketing e custar mais por mensagem.',
    },
    sent: 'Enviado para análise do WhatsApp.',
    reused: 'Este texto já tinha sido aprovado e está em uso.',
    cancelled: 'Envio cancelado.',
  },
  [Locale.enUS]: {},
});
