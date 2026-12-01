import { PageGroup, type SeoPage } from './types.ts';

export const sinal = {
  group: PageGroup.problemas,
  slug: 'cobranca-de-sinal',
  title: 'Cobrança de sinal pelo WhatsApp',
  description:
    'Peça um sinal por Pix para reservar o horário sem constrangimento. O dinheiro vai direto para você; o assistente só pede e confere.',
  h1: 'Cobrar sinal sem virar o chato da conversa.',
  lede: 'Muitos profissionais querem pedir um sinal e evitam, por medo de afastar o paciente. Quando o pedido é automático e igual para todos, deixa de ser pessoal.',
  sections: [
    {
      heading: 'Como funciona',
      paragraphs: [
        'Você define para quais serviços pede sinal e de quanto. Na hora de marcar, o assistente explica a regra, envia o pedido de pagamento por Pix e só confirma o horário depois do pagamento.',
      ],
      bullets: [
        'O valor vem sempre da sua configuração, nunca de uma resposta inventada.',
        'O dinheiro vai direto para você: pelo Mercado Pago conectado ou pela sua chave Pix, com confirmação sua.',
        'Se o paciente manda o comprovante em foto, você vê e confere no painel.',
        'A política de devolução e de cancelamento é a que você escreveu.',
      ],
    },
    {
      heading: 'O que nunca fazemos',
      paragraphs: [
        'Nós nunca guardamos dinheiro de paciente. O sinal é entre o paciente e você. Nós cobramos só a nossa assinatura, em separado.',
      ],
    },
    {
      heading: 'Quando faz sentido',
      paragraphs: [
        'Costuma fazer sentido para primeiras consultas, horários muito disputados ou pacientes que já faltaram. Você escolhe onde usar e pode desligar quando quiser. Veja os planos para saber o que está incluído em cada um.',
      ],
    },
  ],
} as const satisfies SeoPage;
