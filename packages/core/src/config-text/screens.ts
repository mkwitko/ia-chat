import { FixTarget } from '../setup-check/setup-check.ts';

// H-276: the screens the settings chat may point to, with the panel's own paths. The model picks
// a key; the label and the address come from here.

export const ConfigScreen = {
  ...FixTarget,
  timeOff: 'time_off',
  address: 'address',
  business: 'business',
  tone: 'tone',
  playbook: 'playbook',
  autonomy: 'autonomy',
  outside: 'outside',
  packages: 'packages',
  discounts: 'discounts',
  notifications: 'notifications',
  autoMessages: 'auto_messages',
  billing: 'billing',
  usage: 'usage',
  team: 'team',
  simulator: 'simulator',
  support: 'support',
  professionals: 'professionals',
  receivables: 'receivables',
  anamnesis: 'anamnesis',
  area: 'area',
  assistant: 'assistant',
  preregistration: 'preregistration',
  customers: 'customers',
  agenda: 'agenda',
  conversations: 'conversations',
  results: 'results',
  home: 'home',
} as const;
export type ConfigScreen = (typeof ConfigScreen)[keyof typeof ConfigScreen];

export interface ScreenLink {
  label: string;
  to: string;
}

export const SCREEN_LINK: Readonly<Record<ConfigScreen, ScreenLink>> = {
  whatsapp: { label: 'WhatsApp', to: '/mais/consultorio/whatsapp' },
  hours: { label: 'Horários de atendimento', to: '/mais/consultorio/horarios' },
  services: { label: 'Serviços e preços', to: '/mais/consultorio/servicos' },
  professional_services: {
    label: 'Quem faz cada serviço',
    to: '/mais/consultorio/horarios/servicos',
  },
  payments: { label: 'Pagamentos e cancelamento', to: '/mais/consultorio/pagamentos' },
  knowledge: { label: 'Perguntas e respostas', to: '/mais/assistente/base' },
  calendar: { label: 'Google Agenda', to: '/mais/consultorio/google-agenda' },
  time_off: { label: 'Folgas e férias', to: '/mais/consultorio/horarios/datas' },
  address: { label: 'Endereço', to: '/mais/consultorio/endereco' },
  business: { label: 'Dados do consultório', to: '/mais/consultorio/negocio' },
  tone: { label: 'Tom de voz', to: '/mais/assistente/tom' },
  playbook: { label: 'Roteiro do assistente', to: '/mais/assistente/roteiro' },
  autonomy: { label: 'O que ele faz sozinho', to: '/mais/assistente/autonomia' },
  outside: { label: 'Assuntos pessoais e vendedores', to: '/mais/assistente/outros-assuntos' },
  packages: { label: 'Pacotes', to: '/mais/consultorio/servicos/pacotes' },
  discounts: { label: 'Descontos', to: '/mais/consultorio/servicos/descontos' },
  notifications: { label: 'Avisos e lembretes', to: '/mais/conta/avisos' },
  auto_messages: { label: 'Mensagens automáticas', to: '/mais/assistente/retorno' },
  billing: { label: 'Assinatura', to: '/mais/conta/assinatura' },
  usage: { label: 'Plano e uso', to: '/mais/conta/plano-e-uso' },
  team: { label: 'Equipe', to: '/mais/equipe' },
  simulator: { label: 'Testar o assistente', to: '/mais/assistente/simulador' },
  support: { label: 'Ajuda', to: '/mais/ajuda' },
  professionals: { label: 'Quem atende', to: '/mais/consultorio/quem-atende' },
  receivables: { label: 'Recebimentos', to: '/mais/consultorio/recebimentos' },
  anamnesis: { label: 'Anamnese', to: '/mais/assistente/anamnese' },
  area: { label: 'Sua área', to: '/mais/consultorio/area' },
  assistant: { label: 'Assistente', to: '/mais/assistente' },
  preregistration: { label: 'Cadastro do paciente novo', to: '/mais/assistente/cadastro' },
  customers: { label: 'Clientes', to: '/clientes' },
  agenda: { label: 'Agenda', to: '/agenda' },
  conversations: { label: 'Conversas', to: '/conversas' },
  results: { label: 'Resultados', to: '/resultados' },
  home: { label: 'Início', to: '/inicio' },
};
