import { Locale, dateFormat, locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';

const MONTH = dateFormat({ month: 'long', year: 'numeric', timeZone: 'UTC' });

export const ReferralCopy = defineMessages({
  [Locale.ptBR]: {
    title: 'Indique e ganhe',
    intro:
      'Conhece outro profissional que perde cliente por mensagem sem resposta? Mande o seu link para ele, pelo WhatsApp ou como preferir. Ele ganha desconto na 1ª mensalidade e você também.',
    linkHeading: 'Seu link',
    linkLabel: 'Link para compartilhar',
    codeLabel: 'Seu código',
    copy: 'Copiar link',
    share: 'Mandar pelo WhatsApp',
    shareText: (link: string) =>
      `Uso o Consultório Aberto para responder meus clientes no WhatsApp na hora. Pelo meu link você ganha desconto na primeira mensalidade: ${link}`,
    howHeading: 'Regras',
    copied: 'Link copiado.',
    copyFailed: 'Não conseguimos copiar. Selecione o link e copie.',
    countHeading: 'Pedidos de convite',
    signups: (count: number) => {
      if (count === 0) return 'Ninguém pediu convite com o seu link ainda.';
      return count === 1
        ? '1 pessoa pediu convite com o seu link.'
        : `${String(count)} pessoas pediram convite com o seu link.`;
    },
    noMessages:
      'Nós nunca escrevemos para quem você indica: só quem preenche o formulário do site recebe a confirmação do próprio pedido.',
    rules: [
      'O desconto do negócio indicado sai da 1ª mensalidade, nunca da taxa de implantação.',
      'Você ganha depois que o negócio indicado paga a 1ª mensalidade. Um desconto por negócio indicado.',
      'No máximo um desconto por mensalidade. Se você ganhar mais de um, os outros ficam para os meses seguintes.',
      'Não conta indicar a si mesmo nem um negócio com o mesmo CPF ou CNPJ (ou outra filial da mesma empresa) que o seu.',
    ],
    discountsHeading: 'Quanto vale cada indicação',
    discountsIntro:
      'Depende do plano que o negócio indicado escolher. Ele ganha o desconto na 1ª mensalidade; você ganha o mesmo desconto na sua próxima mensalidade.',
    percentOff: (percent: number) => `${String(percent)}%`,
    offFirstMonth: 'de desconto em uma mensalidade',
    referralsHeading: 'Quem abriu conta com o seu link',
    referralsEmpty:
      'Ninguém abriu conta com o seu link ainda. Quando abrir, aparece aqui com o andamento.',
    since: (date: string) => `Desde ${new Date(date).toLocaleDateString(locale)}`,
    states: {
      signed_up: 'Cadastrou',
      activated: 'Ativou: pagou a taxa de implantação',
      subscribed: 'Assinou: pagou a 1ª mensalidade, você ganhou o desconto',
      ineligible: 'Não conta: mesmo CPF ou CNPJ que o seu',
    },
    creditsHeading: 'Seus descontos',
    creditsEarned: (count: number) => {
      if (count === 0) return 'Você ainda não ganhou desconto.';
      return count === 1 ? '1 desconto ganho.' : `${String(count)} descontos ganhos.`;
    },
    creditsWaiting: (count: number) =>
      count === 1
        ? '1 esperando a próxima mensalidade.'
        : `${String(count)} esperando as próximas mensalidades.`,
    creditLine: (dueDate: string, money: string, percent: number) =>
      `Mensalidade de ${MONTH.format(new Date(dueDate))}: ${money} a menos (${String(percent)}%)`,
    loadFailed: 'Não conseguimos carregar. Tente de novo.',
  },
  [Locale.enUS]: {},
});
