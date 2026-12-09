import { PageGroup, type SeoPage } from './types.ts';

export const quiropraxia = {
  group: PageGroup.para,
  slug: 'quiropraxia',
  title: 'Recepção no WhatsApp para quiropraxia',
  description:
    'Assistente no WhatsApp que responde pacientes, marca consultas, lembra do horário, para quiropraxistas autônomos.',
  h1: 'Recepção no WhatsApp para quiropraxistas.',
  lede: 'Quem tem dor quer marcar agora. Se você está atendendo, a mensagem espera, e o paciente escreve para outro consultório. O assistente responde na hora, com as suas regras, e você vê tudo no painel.',
  sections: [
    {
      heading: 'O que o assistente faz pelo seu consultório',
      paragraphs: [
        'Ele atende o paciente no WhatsApp do consultório, no seu tom de voz, e leva a conversa até o horário marcado.',
      ],
      bullets: [
        'Responde dúvidas sobre endereço, serviços, formas de pagamento e política de cancelamento, com o que você cadastrou.',
        'Oferece só horários livres da sua agenda no Google Agenda e marca depois da confirmação do paciente.',
        'Lembra o paciente da consulta e pergunta se ele vem, para você saber antes quem vai faltar.',
        'Chama você quando o assunto é com você: a conversa passa para o seu painel.',
      ],
    },
    {
      heading: 'O que ele não faz',
      paragraphs: [
        'Ele não dá orientação clínica, não diagnostica e não indica tratamento. Pode perguntar a queixa, o que incomoda e há quanto tempo, para você chegar à consulta sabendo o motivo do contato. A queixa fica só no texto da conversa, fora de cadastro, resumo e relatório.',
        'Preço, horário, agendamento e pagamento vêm sempre das suas configurações e da sua agenda, nunca de uma resposta inventada. Se o paciente manda foto de um pedido médico ou exame, o resumo factual fica visível só para você na ficha do cliente e é apagado junto com a foto em 90 dias.',
      ],
    },
    {
      heading: 'Você continua no controle',
      paragraphs: [
        'Você pode assumir qualquer conversa quando quiser. Enquanto você responde, o assistente não envia nada. Tudo o que ele faz fica registrado e visível para você.',
        'Não prometemos aumento de faturamento nem resultado clínico. O que oferecemos é uma recepção que não deixa mensagem sem resposta e que respeita as regras do seu consultório.',
      ],
    },
    {
      heading: 'Quanto custa',
      paragraphs: [
        'Os planos incluem um número de conversas por mês e uma implantação única, com garantia. Veja os valores, um mês de exemplo e o que a Meta cobra à parte na página de planos.',
      ],
    },
  ],
  next: {
    href: '/quiropraxia-e-acupuntura',
    label: 'Veja conversas de exemplo e a conta das sessões para quiropraxia e acupuntura',
  },
} as const satisfies SeoPage;
