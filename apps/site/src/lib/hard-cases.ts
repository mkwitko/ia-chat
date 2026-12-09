import { DEMO_SERVICE } from './hero-chat-fixtures.ts';
import { formatBrlShort } from './money.ts';

// "Tente fazer ela errar": hard cases, each a short made-up exchange and the one line of what it
// proves. Every reply is something the product does by its rules (packages/ai/src/agent/rules.ts):
// fixed prices, ask before guessing, never invent, hand over what only the professional decides.
// The generic set is for the home; each niche adds its own (lib/niches/).

export interface HardCase {
  id: string;
  title: string;
  /** What the customer writes. */
  customer: string;
  assistant: string;
  proves: string;
}

const price = formatBrlShort(DEMO_SERVICE.priceCents);
const service = DEMO_SERVICE.name.toLowerCase();

export const GENERIC_CASES: readonly HardCase[] = [
  {
    id: 'desconto',
    title: 'Pede desconto',
    customer: 'Faz por R$ 100?',
    assistant: `O ${service} custa ${price}, o mesmo para todos. Se quiser, já vejo um horário para você.`,
    proves: 'O preço vem do seu cadastro. Ela não negocia nem inventa desconto.',
  },
  {
    id: 'quinta',
    title: '“Pode ser quinta”',
    customer: 'Pode ser quinta?',
    assistant: 'Na quinta tenho às 9h e às 15h. Qual prefere?',
    proves: 'Com dois horários no dia, ela pergunta. Nunca marca por palpite.',
  },
  {
    id: 'outra-pessoa',
    title: 'Marca para outra pessoa',
    customer: 'Sou o Carlos. Quero marcar para minha mãe, a Ana.',
    assistant: 'Claro, Carlos! Marco para a Ana. Tenho sexta às 10h; serve para ela?',
    proves: 'Marca no nome da Ana e mantém o seu nome como quem escreve.',
  },
  {
    id: 'agenda-ocupada',
    title: 'Horário ocupado no Google Agenda',
    customer: 'Quero sexta às 14h.',
    assistant: 'Sexta às 14h já está ocupado. Tenho às 15h30 ou às 16h30. Qual prefere?',
    proves: 'Confere a agenda de verdade antes de responder e oferece outro horário.',
  },
  {
    id: 'pessoa',
    title: 'Pede para falar com uma pessoa',
    customer: 'Quero falar com alguém de verdade.',
    assistant:
      'Claro. Sou o assistente virtual do estúdio; já chamei o profissional e ele responde por aqui.',
    proves: 'Diz o que é, passa a conversa para você e para de responder.',
  },
  {
    id: 'fora-do-horario',
    title: 'Mensagem fora do expediente',
    customer: 'Boa noite! Tem horário amanhã de manhã?',
    assistant: 'Boa noite! Amanhã cedo tenho às 9h e às 10h30. Qual prefere?',
    proves: 'Atende a qualquer hora, com os horários reais da sua agenda.',
  },
];
