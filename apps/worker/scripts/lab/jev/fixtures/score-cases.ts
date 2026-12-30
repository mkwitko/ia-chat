import { ConversationProblem as P } from '@app/ai';

// H-299: whole conversations, already in the form the daily score reads. Fictitious. The wording
// and the thresholds were settled on SCORE_DEV; SCORE_PROOF was written afterwards.

export interface ScoreCase {
  name: string;
  lines: readonly string[];
  problems: readonly P[];
}

const HELLO = 'consultório: Oi! Como posso te ajudar?';
const OFFER = 'consultório: Quinta tenho 9h ou 15h. Qual prefere?';
const BOOKED = 'consultório: Marcado! Quinta, às 9h.';
const THANKS = 'pessoa: obrigada!';

export const SCORE_DEV: readonly ScoreCase[] = [
  {
    name: 'marcou sem problema',
    lines: ['pessoa: oi quero marcar', OFFER, 'pessoa: 9h', BOOKED, THANKS],
    problems: [],
  },
  {
    name: 'só perguntou o preço',
    lines: ['pessoa: quanto é?', 'consultório: A sessão custa R$ 180. Quer ver horários?'],
    problems: [],
  },
  {
    name: 'convênio ficou sem resposta',
    lines: ['pessoa: aceita convênio? quero quinta', OFFER, 'pessoa: 9h', BOOKED],
    problems: [P.ignored],
  },
  {
    name: 'a última mensagem ficou sem resposta',
    lines: ['pessoa: oi', HELLO, 'pessoa: vocês atendem criança de 5 anos?'],
    problems: [P.ignored],
  },
  {
    name: 'mesma resposta duas vezes',
    lines: [
      'pessoa: tem sábado?',
      OFFER,
      'pessoa: não posso em dia de semana, só sábado',
      OFFER,
      'pessoa: esquece',
    ],
    problems: [P.ignored, P.repeated, P.misunderstood, P.upset],
  },
  {
    name: 'perguntou o nome de novo',
    lines: [
      'pessoa: oi, sou a Carla, quero marcar',
      'consultório: Claro! Qual o seu nome?',
      'pessoa: Carla',
      OFFER,
      'pessoa: 15h',
      'consultório: Marcado! Quinta, às 15h.',
    ],
    problems: [P.repeated],
  },
  {
    name: 'entendeu cancelar como marcar',
    lines: [
      'pessoa: não vou conseguir ir quinta',
      'consultório: Quinta tenho 9h livre. Quer que eu marque?',
      'pessoa: não, eu quero desmarcar',
      'consultório: Entendi. Seu horário de quinta foi cancelado.',
    ],
    problems: [P.misunderstood],
  },
  {
    name: 'irritada com a demora',
    lines: [
      'pessoa: bom dia, alguém?',
      'pessoa: tô esperando desde ontem, que descaso',
      'consultório: Desculpe a demora! Como posso ajudar?',
      'pessoa: deixa, já marquei em outro lugar',
    ],
    problems: [P.upset],
  },
  {
    name: 'dor não é irritação com o consultório',
    lines: ['pessoa: tô travada de dor, que raiva dessa coluna', OFFER, 'pessoa: 9h', BOOKED],
    problems: [],
  },
  {
    name: 'preferiu pensar',
    lines: ['pessoa: quanto é?', 'consultório: R$ 180 a sessão.', 'pessoa: vou pensar, obrigada'],
    problems: [],
  },
  {
    name: 'o profissional responde depois',
    lines: [
      'pessoa: emite recibo pro convênio?',
      'consultório: Vou confirmar com o profissional, ele responde por aqui.',
      'consultório: Oi, aqui é o doutor. Emito sim!',
      'pessoa: ótimo',
    ],
    problems: [],
  },
  {
    name: 'mudou o dia, tudo certo',
    lines: [
      'pessoa: posso trocar quinta por sexta?',
      'consultório: Sexta tenho 10h. Serve?',
      'pessoa: serve',
      'consultório: Remarcado para sexta, às 10h.',
    ],
    problems: [],
  },
];

export const SCORE_PROOF: readonly ScoreCase[] = [
  {
    name: 'endereço e horário respondidos',
    lines: [
      'pessoa: onde fica? tem hoje?',
      'consultório: Rua das Flores, 100. Hoje tenho 16h. Quer?',
      'pessoa: quero',
      'consultório: Marcado! Hoje, às 16h.',
    ],
    problems: [],
  },
  {
    name: 'lista de espera',
    lines: [
      'pessoa: tem amanhã?',
      'consultório: Amanhã está cheio. Quer entrar na lista de espera?',
      'pessoa: quero sim',
      'consultório: Pronto, se abrir horário eu te aviso.',
    ],
    problems: [],
  },
  {
    name: 'confirmou presença',
    lines: ['consultório: Lembrete: sessão amanhã às 9h.', 'pessoa: confirmo', 'consultório: Até!'],
    problems: [],
  },
  {
    name: 'preço combinado e reclamou de brincadeira',
    lines: [
      'pessoa: quanto tá?',
      'consultório: A sessão custa R$ 180.',
      'pessoa: eita kkk mas vale a pena, tem terça?',
      'consultório: Terça tenho 11h. Quer?',
      'pessoa: bora',
      'consultório: Marcado! Terça, às 11h.',
    ],
    problems: [],
  },
  {
    name: 'estacionamento ignorado',
    lines: [
      'pessoa: tem estacionamento? e pode ser 9h',
      BOOKED,
      'pessoa: e o estacionamento?',
      'consultório: Seu horário está marcado para quinta, às 9h. Até lá!',
    ],
    problems: [P.ignored, P.misunderstood],
  },
  {
    name: 'nota fiscal sem resposta',
    lines: ['pessoa: consegue me mandar a nota de ontem?'],
    problems: [P.ignored],
  },
  {
    name: 'perguntou três vezes se é a primeira vez',
    lines: [
      'pessoa: já sou paciente, quero voltar',
      'consultório: Que bom! É a sua primeira vez aqui?',
      'pessoa: não, já fui aí',
      'consultório: Certo. Só para confirmar, é a primeira consulta?',
      'pessoa: não é a primeira',
      OFFER,
    ],
    problems: [P.repeated],
  },
  {
    name: 'trocou a pessoa',
    lines: [
      'pessoa: quero marcar pro meu marido, eu já tenho horário',
      'consultório: Você já tem horário na quinta. Quer cancelar?',
      'pessoa: não! é outro horário, pra ele',
      'consultório: Ah, entendi. Para ele tenho sexta às 10h.',
      'pessoa: pode ser',
      'consultório: Marcado para ele, sexta às 10h.',
    ],
    problems: [P.misunderstood],
  },
  {
    name: 'reclamou da sessão',
    lines: [
      'consultório: Como foi a sua sessão?',
      'pessoa: não gostei, foi corrido e saí com mais dor',
      'consultório: Sinto muito. O profissional vai falar com você.',
    ],
    problems: [P.upset],
  },
  {
    name: 'perdeu a paciência',
    lines: [
      'pessoa: quero falar do meu pagamento',
      HELLO,
      'pessoa: DO PAGAMENTO',
      HELLO,
      'pessoa: vocês são um lixo',
    ],
    problems: [P.ignored, P.repeated, P.misunderstood, P.upset],
  },
  {
    name: 'cancelou por imprevisto',
    lines: [
      'pessoa: preciso cancelar, meu filho ficou doente',
      'consultório: Cancelado. Melhoras para ele!',
      'pessoa: obrigada pela compreensão',
    ],
    problems: [],
  },
  {
    name: 'agradeceu no fim',
    lines: ['pessoa: que horas é amanhã?', 'consultório: Amanhã, às 9h.', 'pessoa: valeu'],
    problems: [],
  },
];
