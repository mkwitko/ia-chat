import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { ServiceFormat } from '../profile/profile-api';

// H-70 (owner, 02/12/2026): more about the work, written for the assistant to use.

export const AreaExtrasCopy = defineMessages({
  [Locale.ptBR]: {
    formatLegend: 'Como você atende?',
    formatHint: 'Toque em todos que valem.',
    formats: [
      { value: ServiceFormat.inPerson, label: 'Presencial' },
      { value: ServiceFormat.online, label: 'Online' },
      { value: ServiceFormat.home, label: 'A domicílio' },
    ],
    homeArea: 'Onde você atende a domicílio?',
    homeAreaPlaceholder: 'Ex.: Zona sul e Centro',
    insurancesHeading: 'Convênios e reembolso',
    insurances: 'Quais convênios você aceita?',
    insurancesPlaceholder: 'Ex.: Plano Exemplo, Saúde Modelo',
    privateOnly: 'Atendo só particular',
    receipt: 'Emito recibo para o cliente pedir reembolso',
    audience: 'Quem você atende e quem não atende?',
    audiencePlaceholder: 'Ex.: Adultos e idosos. Não atendo crianças menores de 12 anos.',
    preparation: 'O que o cliente deve levar ou se preparar?',
    preparationPlaceholder: 'Ex.: Roupa confortável e exames recentes, se tiver.',
  },
  [Locale.enUS]: {},
});
