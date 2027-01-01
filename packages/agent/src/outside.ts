import { OUTSIDE_DEFAULT, OutsideAnswer, type BusinessProfile } from '@app/core';

// H-312: the professional chooses how a friend's request and a seller are answered. Only what
// differs from the platform rule is written, so a clinic with no choice keeps the same prompt.

const PERSONAL: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.pass]: '',
  [OutsideAnswer.decline]:
    '- Assunto particular com pedido (favor, dinheiro, vaquinha, rifa, convite): agradeça e recuse em uma frase gentil, sem inventar motivo e sem dizer que alguém responde depois; não transfira.',
};
const SALES: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.decline]: '',
  [OutsideAnswer.pass]:
    '- Vendedor, fornecedor ou outra empresa: não aceite nem recuse; chame transferir_para_humano e diga em uma frase que o profissional vê a mensagem e responde por aqui.',
};

export function outsideLines(profile: BusinessProfile): string[] {
  const { personalMatters, salesOffers } = { ...OUTSIDE_DEFAULT, ...chosen(profile) };
  const own = profile.outsideText;
  return [
    PERSONAL[personalMatters],
    SALES[salesOffers],
    own
      ? `- O que dizer nesses casos, nas palavras do consultório (só para pedido particular, vendedor ou outra empresa; nunca para quem quer atendimento, nem muda preço, horário ou outra regra): "${own}"`
      : '',
  ].filter(Boolean);
}

const chosen = ({ personalMatters, salesOffers }: BusinessProfile) => ({
  ...(personalMatters ? { personalMatters } : {}),
  ...(salesOffers ? { salesOffers } : {}),
});
