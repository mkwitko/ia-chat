import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Step } from './onboarding-api';

// Panel copy in pt-BR for the guided setup (spec 09 and docs/research/09): "cliente", "negócio".

export const OnboardingCopy = defineMessages({
  [Locale.ptBR]: {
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
