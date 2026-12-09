import { formatReais } from '../config-text/money.ts';

// H-128: what each setup issue says to the owner, in plain words. Names are the owner's own
// setup (services, knowledge questions), never patient data.

export const SetupCopy = {
  whatsappMissing: 'Conecte o WhatsApp do consultório.',
  hoursMissing: 'Defina os dias e horários em que você atende.',
  noVisibleService: 'Cadastre pelo menos um serviço que o paciente possa marcar.',
  serviceWithoutProfessional: (name: string) =>
    `Ninguém está marcado para atender “${name}”. Escolha quem faz esse serviço.`,
  zeroPrice: (name: string) => `“${name}” está com valor R$ 0,00. Confira o preço.`,
  shortNoticePolicy:
    'Sua regra de desmarcação está escrita, mas o prazo mínimo para desmarcar é menor que 24 horas. Confira se os dois dizem a mesma coisa.',
  knowledgePrice: (question: string, cents: number) =>
    `A resposta de “${question}” fala em ${formatReais(cents)}, valor que não está nos seus serviços, pacotes ou descontos.`,
  knowledgeTime: (question: string, time: string) =>
    `A resposta de “${question}” fala em ${time}, fora dos seus horários de atendimento.`,
  healthPreparation: (name: string) =>
    `O preparo de “${name}” fala de saúde. O assistente não dá orientação de saúde: deixe só a parte prática.`,
  pixWithoutKey: 'A cobrança por Pix está ligada, mas falta a sua chave Pix.',
  calendarError:
    'O Google Agenda precisa ser conectado de novo para o assistente ver seus horários.',
  firstVisitMissing:
    'Sua área costuma começar por uma primeira consulta. Cadastre esse serviço (por exemplo, “Avaliação inicial”) para o assistente oferecer a quem vem pela primeira vez.',
} as const;
