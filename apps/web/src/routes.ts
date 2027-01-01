export const Route = {
  login: '/entrar',
  signUp: '/criar-conta',
  invite: '/convite/:token',
  /** H-81: the client's questionnaire, public; the token is in the fragment. */
  anamnesis: '/anamnese',
  /** H-83: the client's personal booking link, public; the token is in the fragment. */
  booking: '/agendar',
  forgotPassword: '/esqueci-a-senha',
  resetPassword: '/nova-senha',
  start: '/comecar',
  onboarding: '/configuracao',
  conversations: '/conversas',
  conversation: '/conversas/:id',
  agenda: '/agenda',
  home: '/inicio',
  legacyToday: '/hoje',
  customers: '/clientes',
  customer: '/clientes/:id',
  reactivation: '/clientes/reativar',
  results: '/resultados',
  quality: '/resultados/qualidade',
  resultsAsk: '/resultados/perguntar',
  more: '/mais',
  assistant: '/mais/assistente',
  assistantAutonomy: '/mais/assistente/autonomia',
  assistantPlaybook: '/mais/assistente/roteiro',
  assistantAnamnesis: '/mais/assistente/anamnese',
  assistantPrereg: '/mais/assistente/cadastro',
  assistantOutside: '/mais/assistente/outros-assuntos',
  tone: '/mais/assistente/tom',
  knowledge: '/mais/assistente/base',
  simulator: '/mais/assistente/simulador',
  clinic: '/mais/consultorio',
  clinicBusiness: '/mais/consultorio/negocio',
  clinicFind: '/mais/consultorio/negocio/buscar',
  clinicArea: '/mais/consultorio/area',
  clinicServices: '/mais/consultorio/servicos',
  clinicPackages: '/mais/consultorio/servicos/pacotes',
  clinicDiscounts: '/mais/consultorio/servicos/descontos',
  clinicHours: '/mais/consultorio/horarios',
  clinicTimeOff: '/mais/consultorio/horarios/folgas',
  clinicExceptions: '/mais/consultorio/horarios/especiais',
  clinicDates: '/mais/consultorio/horarios/datas',
  clinicProServices: '/mais/consultorio/horarios/servicos',
  clinicAddress: '/mais/consultorio/endereco',
  clinicTeam: '/mais/consultorio/quem-atende',
  clinicPayments: '/mais/consultorio/pagamentos',
  clinicReceivables: '/mais/consultorio/recebimentos',
  clinicCharge: '/mais/consultorio/recebimentos/cobrar',
  clinicCalendar: '/mais/consultorio/google-agenda',
  clinicWhatsapp: '/mais/consultorio/whatsapp',
  importReview: '/mais/consultorio/whatsapp/revisar-importacao',
  account: '/mais/conta',
  accountNotifications: '/mais/conta/avisos',
  configChat: '/mais/conversar',
  referral: '/mais/conta/indique-e-ganhe',
  usage: '/mais/conta/plano-e-uso',
  billing: '/mais/conta/assinatura',
  team: '/mais/equipe',
  growth: '/mais/assistente/retorno',
  support: '/mais/ajuda',
  teamInvite: '/convite-equipe/:id',
  operator: '/operador',
  operatorLogs: '/operador/registros',
} as const;

/** Old addresses, kept working after the settings moved under "Meu consultório" (26/11/2026). */
export const LegacyRoute = {
  availability: '/agenda/disponibilidade',
  profile: '/mais/perfil',
  services: '/mais/servicos',
  connections: '/mais/conexoes',
  importReview: '/mais/conexoes/revisar-importacao',
  usage: '/mais/plano-e-uso',
  billing: '/mais/assinatura',
  growth: '/mais/retorno',
  referral: '/mais/indicacao',
  /** The theme left this screen for the shell toggle (owner, 03/12/2026). */
  notifications: '/mais/conta/avisos-e-aparencia',
  /** "Configurar falando" became the chat (H-276). */
  configText: '/mais/conta/falar',
} as const;
export type LegacyRoute = (typeof LegacyRoute)[keyof typeof LegacyRoute];

export const invitePath = (token: string) => `/convite/${token}`;
export const teamInvitePath = (id: string) => `/convite-equipe/${id}`;
/** An open conversation: on the phone the thread owns the whole screen (no bottom bar). */
export const inThread = (pathname: string) => pathname.startsWith(`${Route.conversations}/`);
/** The screens that own the whole height, their own field at the bottom (no bottom bar). */
export const ownsHeight = (pathname: string) => inThread(pathname) || pathname === Route.configChat;

export const conversationPath = (id: string) => `${Route.conversations}/${id}`;
export const customerPath = (id: string) => `${Route.customers}/${id}`;
