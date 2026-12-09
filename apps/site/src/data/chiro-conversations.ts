import { PILOT_PACKAGES, PILOT_SERVICE } from '../lib/hero-chat-fixtures.ts';
import { formatBrl } from '../lib/money.ts';
import { DemoAuthor, type DemoConversation } from './demo-conversations.ts';

// VEN-06: illustrative conversations for quiropraxia e acupuntura. Unlike demo-conversations.ts
// these are NOT lab transcripts: the patients and the words are made up. The service and its price
// come from the pilot's real list (owner authorization, 26/11/2026). Following packages/ai/src/agent/rules.ts:
// the assistant quotes prices exactly as written in the profile (never a computed per-session value),
// asks the complaint at most once, gives no health advice and hands over what only the professional decides.

const P = DemoAuthor.patient;
const A = DemoAuthor.assistant;
const S = PILOT_SERVICE;
const [small, large] = PILOT_PACKAGES;
const FIRST = `${S.name.toLowerCase()} (${S.detail}) dura ${String(S.minutes)} min e custa ${formatBrl(S.priceCents)}`;

export const CHIRO_CONVERSATIONS: readonly DemoConversation[] = [
  {
    slug: 'quiropraxia-primeira-consulta',
    title: 'Quiropraxia: primeira consulta',
    scenario: 'A pessoa pergunta o valor, conta o que incomoda e marca. A IA não avalia a queixa.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: P, text: 'Oi, boa noite! Quanto é a primeira consulta de quiropraxia?' },
      {
        from: A,
        text: `Oi, Marina! A ${FIRST}. Me conta o que está incomodando e há quanto tempo, para o profissional já chegar sabendo?`,
      },
      { from: P, text: 'Dor na lombar faz umas 3 semanas. Será que é hérnia?' },
      {
        from: A,
        text: 'Entendi, obrigada por contar. Quem avalia isso é o profissional, na consulta; eu não consigo dizer o que é. Quer que eu veja os horários mais próximos?',
      },
      { from: P, text: 'Quero sim, de preferência quinta' },
      {
        from: A,
        text: 'Quinta tenho 9:00 ou 16:00. Qual prefere?',
      },
    ],
  },
  {
    slug: 'acupuntura-receio',
    title: 'Acupuntura: receio com agulha',
    scenario:
      'Medo de agulha não vira conselho clínico nem promessa; a IA acolhe e oferece horário.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: P, text: 'Olá, queria marcar acupuntura, mas tenho medo de agulha' },
      {
        from: A,
        text: 'Oi, Carlos! Sem problema, é comum ter esse receio. Não posso prometer que não vai incomodar, mas o profissional conversa com você antes de começar. Posso ver um horário?',
      },
      { from: P, text: 'Pode. Essa consulta é a primeira vez então?' },
      {
        from: A,
        text: `Sim: a ${FIRST}. Tenho quarta às 10:00 ou sexta às 15:00. Qual prefere?`,
      },
      { from: P, text: 'Sexta 15h' },
      {
        from: A,
        text: 'Sexta, 15:00, ficou marcado. Te lembro um dia antes e 2 horas antes.',
      },
    ],
  },
  {
    slug: 'pacote-e-retorno',
    title: 'Pacote e retorno',
    scenario:
      'Quem já foi atendido pergunta de pacote e quantas sessões restam. Valores e saldo vêm do cadastro.',
    plan: 'Exemplo',
    source: 'ilustrativa',
    messages: [
      { from: P, text: 'Oi, vocês têm pacote de sessões?' },
      {
        from: A,
        text: `Oi, Ana! Temos ${String(small.sessions)} sessões por ${formatBrl(small.priceCents)} e ${String(large.sessions)} sessões por ${formatBrl(large.priceCents)}. Quer marcar o retorno?`,
      },
      { from: P, text: 'Quero o de 4. E quantas eu ainda tenho do pacote anterior?' },
      {
        from: A,
        text: 'Vou conferir o seu saldo. Você tem 1 sessão restante do pacote anterior. Quer usar essa no retorno desta semana?',
      },
      { from: P, text: 'Quero! E posso tomar algum remédio antes?' },
      {
        from: A,
        text: 'Essa pergunta é só do profissional, eu não posso orientar. Posso passar a conversa para ele responder por aqui. Enquanto isso, vejo os horários?',
      },
    ],
  },
];
