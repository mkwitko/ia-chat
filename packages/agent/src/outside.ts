import { OUTSIDE_DEFAULT, OutsideAnswer, type BusinessProfile } from '@app/core';

// H-312: the professional chooses how a friend's request and a seller are answered. Both choices
// are always written, the default ones too: left to the platform rule alone, the model passed a
// seller on in 2 of 3 live talks.

const PERSONAL_IS =
  '- Pedido particular (amigo, parente ou conhecido com favor, dinheiro, vaquinha, rifa mesmo que à venda, ou convite)';
const SALES_IS = '- Empresa, fornecedor ou vendedor oferecendo produto, serviço ou parceria';
const PASS =
  'não aceite nem recuse; chame transferir_para_humano e diga em uma frase que o profissional vê a mensagem e responde por aqui.';
const PERSONAL: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.pass]: `${PERSONAL_IS}: ${PASS}`,
  [OutsideAnswer.decline]: `${PERSONAL_IS}: agradeça e recuse em uma frase gentil, sem inventar motivo e sem dizer que alguém responde depois; não transfira.`,
};
const SALES: Readonly<Record<OutsideAnswer, string>> = {
  [OutsideAnswer.pass]: `${SALES_IS}: ${PASS}`,
  [OutsideAnswer.decline]: `${SALES_IS}: agradeça e diga em uma frase que não há interesse; não transfira e não diga que alguém vê ou responde depois.`,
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
