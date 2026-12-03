import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-81: "Anamnese". pt-BR, for the professional.

export const AnamnesisCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Anamnese',
    intro:
      'Perguntas que o cliente responde antes da primeira consulta, para você chegar preparado. Ele pode pular qualquer uma.',
    switchLabel: 'Usar a anamnese',
    switchHint: 'Desligada, ninguém recebe perguntas e você não gera link.',
    whenHeading: 'Quando o cliente recebe',
    afterBooking: 'Depois do primeiro agendamento',
    afterBookingHint:
      'O assistente manda o link uma vez, quando a pessoa marca a primeira consulta.',
    linkOnly: 'Só quando eu mandar',
    linkOnlyHint: 'Você copia o link na ficha do cliente e envia quando quiser.',
    privacyNote:
      'As respostas são dados de saúde: só você e quem atende veem, na ficha do cliente. O assistente não lê nem comenta, e elas somem em 90 dias.',
    ready: 'Começamos com as perguntas prontas da sua área. Ajuste do seu jeito e toque em Salvar.',
    questionsHeading: 'Perguntas',
    questionLabel: (index: number) => `Pergunta ${String(index + 1)}`,
    questionOn: (index: number) => `Usar a pergunta ${String(index + 1)}`,
    kindLabel: (index: number) => `Tipo da resposta da pergunta ${String(index + 1)}`,
    kinds: { text: 'Texto curto', yes_no: 'Sim ou não', choice: 'Escolha uma opção' },
    optionsLabel: (index: number) => `Opções da pergunta ${String(index + 1)}, uma por linha`,
    optionsHint: 'Uma opção por linha, de 2 a 6.',
    up: (index: number) => `Subir a pergunta ${String(index + 1)}`,
    down: (index: number) => `Descer a pergunta ${String(index + 1)}`,
    remove: (index: number) => `Remover a pergunta ${String(index + 1)}`,
    add: 'Adicionar pergunta',
    full: (max: number) => `Até ${String(max)} perguntas.`,
    reset: 'Voltar às perguntas prontas',
    placeholder: 'Ex.: Usa algum remédio no momento?',
    needsOptions: 'Uma pergunta de escolha precisa de 2 a 6 opções.',
  },
  [Locale.enUS]: {},
});
