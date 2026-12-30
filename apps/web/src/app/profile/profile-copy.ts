import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { LateMove, PaymentMethod } from './profile-api';

// Panel copy in pt-BR for the business profile (M-04, spec 11): "cliente" and "negócio".

export const ProfileCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Perfil do negócio',
    intro:
      'O que o assistente conta aos seus clientes. Preço e horário saem só daqui e da agenda, nunca de invenção.',
    businessHeading: 'Seu negócio',
    name: 'Nome do negócio',
    description: 'O que você faz',
    descriptionHint: 'Uma ou duas frases. O assistente usa para se apresentar.',
    phone: 'Telefone público',
    website: 'Site',
    websiteHint: 'Começa com https://',
    social: 'Instagram',
    otherSocial: 'Outras redes (Facebook, TikTok, LinkedIn…)',
    reviewLink: 'Link de avaliação no Google',
    reviewLinkHint: 'Para pedir avaliação depois do atendimento. Opcional.',
    paymentHeading: 'Pagamento e cancelamento',
    paymentLegend: 'Como você recebe',
    notice: 'Até quando o paciente pode desmarcar',
    noticeHint: 'Depois disso, o assistente não desmarca sozinho.',
    moveNotice: 'Até quando o paciente pode remarcar',
    moveNoticeHint: 'Depois disso, vale a escolha de baixo.',
    lateMove: 'E se pedirem para remarcar em cima da hora?',
    lateMoveHint:
      'O assistente só oferece horários livres e avisa você quando mudar. Em qualquer dia, a pessoa pode mudar para a semana que vem e depois desmarcar.',
    sameNotice: 'O mesmo prazo de desmarcar',
    policy: 'Regra de desmarcação, do seu jeito',
    policyHint: 'Ex.: consulta da manhã, avise até a noite anterior.',
    policyPlaceholder: 'Escreva como você explica a regra aos clientes',
    invalidUrl: 'Confira os links: site e avaliação começam com https://.',
    packagesHeading: 'Pacotes',
    packagesIntro: 'Várias sessões vendidas juntas, por um valor só. Opcional.',
    packageName: 'Nome do pacote',
    packageSessions: 'Sessões',
    packageSessionsCount: (count: number) =>
      count === 1 ? '1 sessão' : `${String(count)} sessões`,
    packagePrice: 'Valor do pacote',
    pricePlaceholder: 'R$ 0,00',
    addPackage: 'Adicionar pacote',
    newPackage: 'Novo pacote',
    editPackage: 'Editar pacote',
    editPackageLabel: (name: string) => `Editar o pacote ${name}`,
    perSession: (price: string) => `${price} por sessão`,
    packagesEmptyTitle: 'Venda sessões em pacote',
    removePackageConfirm: (name: string) =>
      `Remover o pacote "${name}"? Quem já comprou continua com as sessões.`,
    noPackages:
      'Cadastre o pacote com o número de sessões e o valor; o assistente informa o preço exato.',
    placesHeading: 'Endereços',
    placesIntro:
      'O primeiro é o endereço principal. Atende em mais de um lugar? Adicione os outros.',
    placeName: 'Nome do lugar',
    placeNamePlaceholder: 'Sala Centro',
    address: 'Endereço completo',
    addressHint: 'Confira e acrescente o número e o complemento.',
    cep: 'CEP',
    cepHint: 'Digite o CEP e o endereço se preenche sozinho.',
    cepLoading: 'Buscando o endereço...',
    cepNotFound: 'Não achamos esse CEP. Escreva o endereço abaixo.',
    arrival: 'Como chegar (opcional)',
    addPlace: 'Adicionar endereço',
    main: 'Principal',
    teamHeading: 'Quem atende',
    teamIntro:
      'Cada profissional tem os próprios horários, bloqueios e serviços. O assistente marca na agenda de quem o cliente pedir, ou oferece os horários de quem faz o serviço.',
    teamName: 'Nome',
    addProfessional: 'Adicionar profissional',
    extraPrice:
      'O plano Clínica inclui dois profissionais. Cada um a mais soma R$ 147 por mês à assinatura, a partir da próxima fatura; remover tira o valor da próxima fatura.',
    hours: 'Horários e serviços',
    inUse: 'Não dá para remover: há agendamentos ligados a este profissional, ou é o primeiro.',
    planLimit:
      'Seu plano inclui um profissional. Mais profissionais fazem parte do plano Clínica; fale com a gente.',
    removeConfirm: (name: string) => `Remover "${name}"?`,
    minutes: (value: number) => `${String(value)} min`,
  },
  [Locale.enUS]: {},
});

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  [PaymentMethod.pix]: 'Pix',
  [PaymentMethod.credit]: 'Cartão de crédito',
  [PaymentMethod.debit]: 'Cartão de débito',
  [PaymentMethod.cash]: 'Dinheiro',
  [PaymentMethod.transfer]: 'Transferência',
};

const MINUTES_PER_HOUR = 60;
const NoticeHours = { none: 0, two: 2, four: 4, half: 12, day: 24, twoDays: 48 } as const;
/** H-301, in the order of the screen: the most conservative first. */
export const LATE_MOVE_LABEL: Readonly<Record<LateMove, string>> = {
  [LateMove.no]: 'Passar o pedido para mim',
  [LateMove.sameDay]: 'Remarcar sozinho, só no mesmo dia',
  [LateMove.anyDay]: 'Remarcar sozinho, em qualquer dia',
};
/** The cancellation notice choices, in minutes (conservative default stays 24 h). */
export const NOTICE_OPTIONS = Object.values(NoticeHours).map((hours) => ({
  minutes: hours * MINUTES_PER_HOUR,
  label: hours === 0 ? 'Sem prazo' : `${String(hours)} horas antes`,
}));
