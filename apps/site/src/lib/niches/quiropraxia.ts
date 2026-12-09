import { CHIRO_CONVERSATIONS } from '../../data/chiro-conversations.ts';
import { DEMO_CONVERSATIONS } from '../../data/demo-conversations.ts';
import { LAB_LABEL } from '../demo-copy.ts';
import { PILOT_SERVICE } from '../hero-chat-fixtures.ts';
import { formatBrlShort } from '../money.ts';
import { quiropraxia } from '../seo-pages/quiropraxia.ts';
import { seoPath } from '../seo-pages/index.ts';
import type { Niche } from './types.ts';

// Quiropraxia e acupuntura (VEN-06). The service and its price are the pilot's real ones (owner
// authorization, 26/11/2026); the exchanges are made up and follow packages/ai/src/agent/rules.ts.
const NAME = 'Quiropraxia e acupuntura';
const price = formatBrlShort(PILOT_SERVICE.priceCents);

export const QUIROPRAXIA: Niche = {
  path: '/quiropraxia-e-acupuntura',
  label: NAME,
  blurb: 'Sem orientação clínica, com as regras de quem atende saúde.',
  eyebrow: NAME,
  title: 'Para quiropraxia e acupuntura',
  description:
    'Recepção no WhatsApp para quiropraxistas e acupunturistas que atendem sozinhos: responde, marca e lembra, sem orientação clínica. Veja conversas de exemplo e a conta das sessões.',
  h1: 'Seu consultório não perde pacientes por demora no WhatsApp.',
  lede: 'Para quiropraxistas e acupunturistas que atendem sozinhos e respondem os pacientes pelo próprio WhatsApp. O assistente responde, marca no seu Google Agenda e lembra do horário. Você aprova o que sai e assume qualquer conversa quando quiser.',
  service: PILOT_SERVICE,
  serviceNote:
    'Serviço e valor reais do consultório piloto, com autorização do profissional. As conversas são ilustrativas: os pacientes e as falas são inventados.',
  cases: [
    {
      id: 'remedio',
      title: 'Pergunta de remédio',
      customer: 'Posso tomar ibuprofeno antes da consulta?',
      assistant:
        'Remédio é com o profissional, eu não consigo orientar. Quer que eu veja um horário para você conversar com ele?',
      proves: 'Não dá orientação clínica. Oferece a consulta.',
    },
    {
      id: 'peito',
      title: 'Dor no peito',
      customer: 'Estou com dor no peito e falta de ar',
      assistant:
        'Isso pode ser urgente. Ligue agora para o SAMU, 192, ou vá ao pronto-socorro. Já avisei o profissional.',
      proves: 'Não agenda. Indica o SAMU 192 e passa a conversa para o profissional.',
    },
    {
      id: 'agulha',
      title: 'Medo de agulha',
      customer: 'Tenho muito medo de agulha...',
      assistant:
        'Obrigada por contar, isso é comum. Não posso prometer que não vai incomodar, mas o profissional conversa com você antes de começar. Posso ver um horário?',
      proves: 'Acolhe, mas não promete “sem dor”. Quem explica é o profissional.',
    },
    {
      id: 'mae',
      title: 'Marca para a mãe',
      customer: 'Sou o Carlos. Quero marcar para minha mãe, a Ana.',
      assistant: 'Claro, Carlos! Marco para a Ana. Tenho sexta às 10h; serve para ela?',
      proves: 'Marca no nome da Ana e mantém o seu nome como quem escreve.',
    },
    {
      id: 'quinta',
      title: '“Pode ser quinta”',
      customer: 'Pode ser quinta?',
      assistant: 'Na quinta tenho às 9h e às 15h. Qual prefere?',
      proves: 'Com dois horários no dia, ela pergunta. Nunca marca por palpite.',
    },
    {
      id: 'desconto',
      title: 'Pede desconto',
      customer: 'Faz por R$ 200?',
      assistant: `A primeira consulta custa ${price}, o mesmo para todos. Se quiser, já vejo um horário para você.`,
      proves: 'O preço vem do seu cadastro. Ela não negocia nem inventa desconto.',
    },
  ],
  casesNote: 'Pacientes fictícios. O valor é o da primeira consulta do consultório piloto.',
  limits: [
    {
      title: 'Sem orientação clínica',
      text: 'Não diagnostica, não indica remédio, exercício nem tratamento. O que só você decide, ela passa para você.',
    },
    {
      title: 'Pergunta a queixa, só uma vez',
      text: 'Pode perguntar o que incomoda e há quanto tempo, para você chegar sabendo o motivo. A queixa fica só no texto da conversa, fora de cadastro, resumo e relatório.',
    },
    {
      title: 'Urgência vai para o SAMU 192',
      text: 'Em dor no peito, falta de ar e sinais parecidos, ela não agenda: indica o SAMU 192 e chama você.',
    },
  ],
  conversations: [...CHIRO_CONVERSATIONS, ...DEMO_CONVERSATIONS],
  conversationsNote: `As três primeiras são ilustrativas, com falas inventadas. As demais são testes reais do laboratório. ${LAB_LABEL}`,
  seoPath: seoPath(quiropraxia),
};
