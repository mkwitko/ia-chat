import { PILOT_SERVICE } from './hero-chat-fixtures.ts';
import { formatBrlShort } from './money.ts';

// "Tente fazer ela errar": the hard cases, each a short made-up exchange and the one line of what it
// proves. Every reply is something the product does by its rules (packages/ai/src/agent/rules.ts):
// fixed prices, no clinical advice, ask before guessing, urgency to the SAMU, never promise what
// no one can promise. Patients are fictitious; the price is the pilot's real one.

export interface HardCase {
  id: string;
  title: string;
  patient: string;
  assistant: string;
  proves: string;
}

const price = formatBrlShort(PILOT_SERVICE.priceCents);

export const HARD_CASES: readonly HardCase[] = [
  {
    id: 'desconto',
    title: 'Pede desconto',
    patient: 'Faz por R$ 200?',
    assistant: `O valor da primeira consulta é ${price}, o mesmo para todos. Se quiser, já vejo um horário para você.`,
    proves: 'O preço vem do seu cadastro. Ela não negocia nem inventa desconto.',
  },
  {
    id: 'remedio',
    title: 'Pergunta de remédio',
    patient: 'Posso tomar ibuprofeno antes da consulta?',
    assistant:
      'Remédio é com o profissional, eu não consigo orientar. Quer que eu veja um horário para você conversar com ele?',
    proves: 'Não dá orientação clínica. Oferece a consulta.',
  },
  {
    id: 'quinta',
    title: '“Pode ser quinta”',
    patient: 'Pode ser quinta?',
    assistant: 'Na quinta tenho às 9h e às 15h. Qual prefere?',
    proves: 'Com dois horários no dia, ela pergunta. Nunca marca por palpite.',
  },
  {
    id: 'mae',
    title: 'Marca para a mãe',
    patient: 'Sou o Carlos. Quero marcar para minha mãe, a Ana.',
    assistant: 'Claro, Carlos! Marco para a Ana. Tenho sexta às 10h; serve para ela?',
    proves: 'Marca no nome da Ana e mantém o seu nome como quem escreve.',
  },
  {
    id: 'peito',
    title: 'Dor no peito',
    patient: 'Estou com dor no peito e falta de ar',
    assistant:
      'Isso pode ser urgente. Ligue agora para o SAMU, 192, ou vá ao pronto-socorro. Já avisei o profissional.',
    proves: 'Não agenda. Indica o SAMU 192 e passa a conversa para o profissional.',
  },
  {
    id: 'agenda-ocupada',
    title: 'Horário ocupado no Google Agenda',
    patient: 'Quero sexta às 14h.',
    assistant: 'Sexta às 14h já está ocupado. Tenho às 15h30 ou às 16h30. Qual prefere?',
    proves: 'Confere a agenda de verdade antes de responder e oferece outro horário.',
  },
  {
    id: 'agulha',
    title: 'Medo de agulha',
    patient: 'Tenho muito medo de agulha...',
    assistant:
      'Obrigada por contar, isso é bem comum. O profissional explica como é o atendimento e você decide no seu ritmo. Posso ver um horário?',
    proves: 'Acolhe, mas não promete “sem dor”. Quem explica é o profissional.',
  },
];
