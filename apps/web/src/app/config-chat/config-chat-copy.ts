import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

// H-276: the settings chat. pt-BR, for a professional who does not like settings screens.

export const ConfigChatCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Configurar por conversa',
    hint: 'Peça a mudança ou pergunte o que falta',
    back: 'Voltar',
    restart: 'Nova conversa',
    threadLabel: 'Conversa de configuração',
    inviteTitle: 'O que você quer ajustar?',
    inviteExample: 'Ex.: "sexta eu paro às 17h"',
    missing: (count: number) =>
      count === 1
        ? 'Falta 1 item. Resolva conversando.'
        : `Faltam ${String(count)} itens. Resolva conversando.`,
    helloReady:
      'Oi! Está tudo configurado. Me diga o que quer mudar ou pergunte como está alguma coisa.',
    helloMissing: (count: number) =>
      count === 1
        ? 'Oi! Eu configuro o assistente com você. Falta só um ponto:'
        : `Oi! Eu configuro o assistente com você, um ponto por vez. Faltam ${String(count)}. O primeiro:`,
    helloPlain: 'Oi! Me diga o que você quer ajustar no assistente ou no consultório.',
    applied: 'Pronto, já está valendo.',
    appliedSome: (left: readonly string[]) =>
      `Pronto, o que você marcou já está valendo. Não mudei: ${left.join('; ')}.`,
    next: 'Próximo ponto:',
    allDone: 'Não falta mais nada. Quer mudar outra coisa?',
    placeholder: 'Escreva ou fale o que quer mudar',
    inputLabel: 'Sua mensagem',
    send: 'Enviar',
    stop: 'Parar resposta',
    speak: 'Falar em vez de escrever',
    listening: 'Ouvindo. Toque no quadrado quando terminar.',
    writing: 'Escrevendo o que você disse',
    stopSpeaking: 'Terminar de falar',
    micBlocked: 'Não consegui usar o microfone.',
    micBlockedHint: 'Permita o microfone para este site no navegador, ou escreva a mensagem.',
    notHeard: 'Não entendi o áudio.',
    notHeardHint: 'Tente de novo, mais perto do celular, ou escreva a mensagem.',
    thinking: 'Pensando',
    footer: 'Nada muda até você tocar em Aplicar.',
    toEnd: 'Ir para o fim da conversa',
    cardHeading: 'Isto vai mudar',
    before: 'Antes',
    after: 'Depois',
    apply: 'Aplicar',
    applyPicked: (count: number) =>
      count === 1 ? 'Aplicar 1 marcada' : `Aplicar ${String(count)} marcadas`,
    pickHint: 'Desmarque o que não quer mudar.',
    skipped: 'Não aplicado, ficou como estava.',
    discard: 'Descartar',
    appliedBadge: 'Aplicado',
    seeIn: (screen: string) => `Ver em ${screen}`,
    discardedBadge: 'Descartado',
    applyFailed: 'Não deu para aplicar tudo.',
    timeTakenHint: 'Um horário acabou de ser ocupado ou reservado. Peça outro por aqui.',
    notSentHint:
      'O WhatsApp não aceitou a mensagem. Se a pessoa escreveu há mais de 24 horas, é preciso esperar ela escrever de novo.',
    documentLabel: 'CPF do cliente',
    documentHint: 'Só o Asaas recebe. Nós não guardamos.',
    busyHint: 'Está em uso ou em análise na Meta, por isso não muda agora.',
    applyFailedHint: 'Confira nas telas o que já mudou e peça de novo por aqui.',
    failed: 'Não consegui responder agora. Tente de novo em instantes ou use as telas.',
    locked: 'A conversa volta quando você ligar o assistente ou escolher um plano.',
    monthLimit: 'Você usou as 200 mensagens deste mês. A conversa volta no dia 1º.',
    totalLimit: 'Você usou as 200 mensagens de antes do plano. Com um plano, são 200 por mês.',
    limitHint: 'Até lá, tudo pode ser mudado pelas telas.',
    allScreens: 'Ver as telas',
    plans: 'Ver os planos',
    topics: 'O que posso fazer',
    tipsTitle: 'Sugestões para você',
    dismissTip: (text: string) => `Dispensar sugestão: ${text}`,
    askHere: 'Mudar pelo chat',
    discarded:
      'Tudo bem, não mudei nada. Se quiser, me diga o que ficou diferente do que você queria.',
  },
  [Locale.enUS]: {},
});
