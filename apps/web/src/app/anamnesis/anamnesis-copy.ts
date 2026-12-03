import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-81: the client's questionnaire page. pt-BR, for the person who booked (never "paciente").

export const PublicAnamnesisCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Antes da sua consulta',
    consent: (business: string) =>
      `São perguntas para ${business} se preparar para te atender. Responder é opcional: você pode pular qualquer pergunta ou todas.`,
    privacy:
      'As respostas vão só para o profissional, não para o assistente do WhatsApp, e são apagadas em 90 dias.',
    start: 'Começar',
    decline: 'Prefiro não responder',
    progress: (current: number, total: number) => `Pergunta ${String(current)} de ${String(total)}`,
    next: 'Próxima',
    finish: 'Enviar',
    skip: 'Pular',
    back: 'Voltar',
    answerLabel: 'Sua resposta',
    doneTitle: 'Obrigado!',
    done: 'Suas respostas foram enviadas ao profissional. Até a consulta!',
    declined: 'Tudo bem. Nada foi enviado. Até a consulta!',
    closedTitle: 'Este link não está mais aberto',
    closed:
      'As perguntas já foram respondidas ou o prazo acabou. Se quiser, peça um novo link pelo WhatsApp.',
    invalidTitle: 'Link não encontrado',
    invalid: 'Confira se o link está completo ou peça um novo pelo WhatsApp.',
    failed: 'Não conseguimos enviar. Confira a internet e tente de novo.',
  },
  [Locale.enUS]: {},
});
