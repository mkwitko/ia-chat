import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Step } from './onboarding-api';

// Panel copy in pt-BR for the guided setup (spec 09 and docs/research/09): "cliente", "negócio".

export const OnboardingCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Configuração guiada',
    intro: 'Seis passos, uns 10 minutos. Fica tudo salvo: dá para parar e continuar depois.',
    progress: (index: number, total: number) => `Passo ${String(index)} de ${String(total)}`,
    back: 'Voltar',
    allDone: 'Configuração concluída. Toque num passo para revisar.',
    documentSaved: 'CPF ou CNPJ já informado.',
    activationNeedsWhatsapp:
      'Para ativar, conecte o WhatsApp (passo 4, “Vamos ligar o seu WhatsApp”). O assistente começa a atender depois do pagamento do primeiro mês.',
    documentRequired: 'Informe o CPF ou CNPJ antes de seguir.',
    whatsappRequired: 'O WhatsApp ainda não está conectado. Conecte ou toque em “Conectar depois”.',
    hoursRequired: 'Confirme pelo menos uma faixa de horário antes de seguir.',
    loadFailed: 'Não conseguimos carregar. Confira a conexão e tente de novo.',
    statusDone: 'Feito',
    statusSkipped: 'Pulado',
    next: 'Continuar',
    specialtyLabel: 'Qual é a sua área?',
    mainArea: 'Sua área principal',
    mainAreaHint: 'Não achou a sua? Toque em “Outra área” e escreva o nome.',
    mainAreaName: 'Nome da sua área',
    mainAreaNamePlaceholder: 'Ex.: Osteopatia',
    otherAreas: 'Atende em outras áreas também? (opcional)',
    otherAreasHint: 'Toque para marcar, ou escreva e toque em Adicionar.',
    otherAreaPlaceholder: 'Ex.: Pilates, Acupuntura',
    addArea: 'Adicionar',
    removeArea: (area: string) => `Tirar ${area}`,
    about: 'Conte um pouco sobre o seu trabalho (opcional)',
    aboutPlaceholder:
      'Ex.: Atendo adultos com dor nas costas e postura. Trabalho com quiropraxia e alongamento, sessões de 40 minutos.',
    aboutHint: 'O assistente usa isso para explicar aos clientes o que você faz.',
    useTemplate: 'Usar exemplos da sua área',
    templateDone: (services: number, answers: number) =>
      `Criamos ${String(services)} serviços e ${String(answers)} respostas de exemplo. Edite os valores antes de ativar.`,
    templateNothingNew: 'Os exemplos já estavam aplicados. Nada foi duplicado.',
    pricesForbidden: 'Na sua área o assistente não informa valores. Os exemplos vêm sem preço.',
    examplesNote: 'Os valores dos exemplos são fictícios. Troque pelos seus.',
    activate: 'Ativar o assistente',
    skipWhatsapp: 'Conectar depois',
    phoneHint:
      'A conexão pede o celular com o app WhatsApp Business por perto. Começou no computador? Dá para terminar este passo no celular.',
    saveHours: 'Confirmar horários e continuar',
    defaultHoursNote:
      'Sugestão inicial: segunda a sexta, das 9h às 18h. Ajuste para o seu horário real antes de confirmar.',
    seeExample: 'Ver uma conversa de exemplo',
    hideExample: 'Fechar a conversa de exemplo',
  },
  [Locale.enUS]: {},
});

interface StepInfo {
  title: string;
  text: string;
}

export const STEP_INFO: Record<Step, StepInfo> = {
  [Step.account]: {
    title: 'Onde seus clientes acham você',
    text: 'Cole o link do seu site ou do Google Maps, ou o texto da bio do Instagram. A gente lê e você confere.',
  },
  [Step.whatsapp]: {
    title: 'Conectar o WhatsApp',
    text: 'Use o mesmo número do app WhatsApp Business.',
  },
  [Step.services]: {
    title: 'Serviços e preços',
    text: 'O assistente só informa o que estiver aqui, com o valor exato.',
  },
  [Step.hours]: {
    title: 'Horários',
    text: 'Os dias e horários em que você atende. O assistente só oferece horário livre dentro desta grade.',
  },
  [Step.simulator]: {
    title: 'Teste com seus dados',
    text: 'Faça uma pergunta como se fosse um cliente. Nada é enviado a ninguém.',
  },
  [Step.activation]: {
    title: 'Ativar',
    text: 'O assistente começa em “aprovar antes de enviar”: cada resposta vira um rascunho e só sai com o seu toque.',
  },
};
