import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { OutsideAnswer, type BusinessProfile } from '../profile/profile-api';

// H-312: Assistente › Assuntos pessoais e vendedores.

export const OUTSIDE_LIMIT = 300;
export const OutsideCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Assuntos pessoais e vendedores',
    intro:
      'Nem toda mensagem é de paciente. Escolha o que o assistente faz quando o assunto não é o seu atendimento.',
    personal: 'Amigo ou conhecido pedindo algo',
    personalHint: 'Favor, dinheiro, vaquinha, rifa, convite.',
    sales: 'Vendedor ou outra empresa',
    salesHint: 'Propaganda, proposta, oferta de serviço.',
    text: 'O que dizer, do seu jeito (opcional)',
    textHint:
      'Vale só para esses casos. Quem quer ser atendido continua sendo atendido normalmente.',
    textPlaceholder: 'Ex.: diga que respondo à noite, depois dos atendimentos.',
    summaryPersonal: 'Pessoal',
    summarySales: 'Vendedor',
  },
  [Locale.enUS]: {},
});

export const OUTSIDE_LABEL: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.pass]: 'Passar a conversa para mim',
  [OutsideAnswer.decline]: 'Recusar com educação',
};
const SHORT: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.pass]: 'passa para você',
  [OutsideAnswer.decline]: 'recusa com educação',
};

/** What holds without a choice; the same as core `OUTSIDE_DEFAULT`. */
export const outsideOf = ({ personalMatters, salesOffers }: BusinessProfile) => ({
  personalMatters: personalMatters ?? OutsideAnswer.pass,
  salesOffers: salesOffers ?? OutsideAnswer.decline,
});

export function outsideSummary(profile: BusinessProfile): string {
  const { personalMatters, salesOffers } = outsideOf(profile);
  return `${OutsideCopy.summaryPersonal}: ${SHORT[personalMatters]} · ${OutsideCopy.summarySales}: ${SHORT[salesOffers]}`;
}
