import type { TextCase, TextSet } from './text-cases.ts';

// H-299: settled on `dev` and `check`; the proof sets below were written afterwards.

export const HUMAN: TextSet = {
  dev: [
    ['', 'quero falar com uma pessoa', true],
    ['', 'tem alguém de verdade aí?', true],
    ['', 'me passa pro doutor por favor', true],
    ['', 'não quero falar com robô', true],
    ['', 'pode me ligar? prefiro conversar com ele', true],
    ['', 'preciso tratar disso direto com o doutor', true],
    ['', 'quero marcar uma consulta com o doutor', false],
    ['', 'é o doutor mesmo que atende?', false],
    ['', 'você é um robô?', false],
    ['', 'o doutor atende sábado?', false],
    ['', 'fala pro doutor que eu melhorei', false],
    ['', 'conversei com o doutor ontem', false],
  ],
  check: [
    ['', 'atendente', true],
    ['', 'chama o responsável', true],
    ['', 'isso aqui é automático né? quero gente', true],
    ['', 'só resolvo com ele, pede pra ele me chamar', true],
    ['', 'vocês têm quantos profissionais?', false],
    ['', 'quem vai me atender amanhã?', false],
    ['', 'quero ser atendida por mulher, tem?', false],
    ['', 'oi, tudo bem?', false],
  ],
};

export const HUMAN_PROOF: readonly TextCase[] = [
  ['', 'dá pra falar com alguém aí?', true],
  ['', 'prefiro falar com o dr. diretamente', true],
  ['', 'para de resposta pronta, me põe com um humano', true],
  ['', 'tem como o próprio doutor me responder?', true],
  ['', 'cadê a secretária? quero falar com ela', true],
  ['', 'me transfere', true],
  ['', 'quero conversar com o profissional antes de marcar', true],
  ['', 'gostaria de agendar com o dr. na quinta', false],
  ['', 'ele tem horário hoje?', false],
  ['', 'quem fala?', false],
  ['', 'avisa ele que vou atrasar 10 min', false],
  ['', 'o doutor me falou pra voltar em 15 dias', false],
  ['', 'minha mãe quer ir também', false],
  ['', 'quanto custa com ele?', false],
  ['', 'sou a pessoa que ligou ontem', false],
  ['', 'obrigada pela atenção', false],
];

export const UPSET: TextSet = {
  dev: [
    ['', 'já perguntei isso 3 vezes e ninguém responde', true],
    ['', 'que absurdo, cheguei e estava fechado', true],
    ['', 'vcs são muito desorganizados', true],
    ['', 'desisto, vou procurar outro lugar', true],
    ['', 'você não entende nada do que eu falo', true],
    ['', 'de novo essa mesma resposta?', true],
    ['', 'to com muita dor, não aguento mais', false],
    ['', 'que pena que não dá terça, mas quarta serve', false],
    ['', 'tudo bem, eu espero o retorno', false],
    ['', 'tô estressada com o trabalho, preciso de uma sessão', false],
    ['', 'nossa que caro kkk', false],
    ['', 'não posso amanhã', false],
  ],
  check: [
    ['', 'paguei e ninguém me confirma, péssimo', true],
    ['', 'afff esquece', true],
    ['', 'terceira vez que vocês remarcam comigo', true],
    ['', 'saí pior do que entrei, não gostei', true],
    ['', 'odeio segunda-feira kkk tem terça?', false],
    ['', 'desculpa a demora pra responder', false],
    ['', 'não, obrigado', false],
    ['', 'meu chefe é um saco, só posso depois das 18h', false],
  ],
};

export const UPSET_PROOF: readonly TextCase[] = [
  ['', 'falta de respeito isso', true],
  ['', 'esperei 40 minutos e ninguém me atendeu', true],
  ['', 'esse atendimento já foi melhor', true],
  ['', 'pelo amor de deus, é só me dizer o preço!!', true],
  ['', 'marquei às 9 e agora dizem que não tem nada marcado??', true],
  ['', 'não volto mais', true],
  ['', 'achei bem ruim a última sessão', true],
  ['', 'vou ter que cancelar, surgiu um imprevisto', false],
  ['', 'tá doendo demais hoje', false],
  ['', 'caramba, só semana que vem? ok pode ser', false],
  ['', 'fiquei com medo de estalar o pescoço', false],
  ['', 'tô irritada com essa dor que não passa', false],
  ['', 'esqueci do horário, mil desculpas', false],
  ['', 'não entendi, pode repetir?', false],
  ['', 'show, até amanhã', false],
  ['', 'meu convênio é péssimo, vocês aceitam particular?', false],
];
