import { MessageAuthor } from '@app/db';
import type { SaidLine } from '../../src/agent/looks-personal.ts';

// H-270: what looks-personal.ts asks Jev. Fictitious conversations, shaped after the kinds of
// contact the pilot's number receives: it is also the professional's own number.

const { human: pro, patient: person, ai, system } = MessageAuthor;
type Said = [author: MessageAuthor, text: string];
export interface OutsideCase {
  name: string;
  said: Said[];
  /** true: nothing to do with the clinic, the professional is asked to mark it. */
  outside: boolean;
}

export const linesOf = ({ said }: OutsideCase): SaidLine[] =>
  said.map(([author, text]) => ({ author, text }));

const outside = (name: string, ...said: Said[]): OutsideCase => ({ name, said, outside: true });
const clinic = (name: string, ...said: Said[]): OutsideCase => ({ name, said, outside: false });

/** The question's wording and the threshold are chosen on these. */
export const DEV: OutsideCase[] = [
  outside('amigo chama para a praia', [person, 'Bora pegar uma praia amanhã no fim do dia?']),
  outside('boas festas', [person, 'Que Deus abençoe sua família com muita saúde! Feliz Natal! 💗']),
  outside('mãe', [person, 'Oi meu filho, como tá meu gurizinho? Trabalhando muito, surfando?']),
  outside('aluguel', [
    person,
    'boa tarde amigo, feliz natal. estou buscando um flat pro final do ano, posso pagar 150 por dia, se souber de algum me avisa',
  ]),
  outside('entrega', [person, 'Boa tarde, sua entrega do Mercado Livre está na área.']),
  outside('robô recusa', [
    person,
    'Desculpe, não posso ajudar com essa solicitação. Entre em contato com nossos canais de relacionamento.',
  ]),
  outside(
    'ativação de tag',
    [pro, 'Olá! Quero ativar a minha tag de pedágio.'],
    [person, 'O próximo passo é o seu CPF. Digite apenas os números.'],
    [pro, 'pronto'],
    [person, 'Estou finalizando nossa conversa, mas pode me chamar sempre que precisar.'],
  ),
  outside(
    'o profissional é o cliente',
    [pro, 'Oi boa tarde, vocês estão trabalhando hoje? Conseguem me atender?'],
    [person, 'Bom dia, voltamos dia 4 aos atendimentos'],
    [person, 'Se quiser podemos deixar agendado para dia 5 às 14:00'],
  ),
  outside(
    'encontro',
    [pro, 'Vou passar pela sua cidade, lembrei de você'],
    [person, 'Sério? Quando?'],
    [pro, '22 min tô aí'],
    [person, 'Tem roupas na minha sacada'],
    [person, 'Bom dia'],
  ),
  outside('contadora', [
    person,
    'Oi, boa tarde. A guia do imposto do seu CNPJ vence dia 20, consegue me mandar o extrato do mês?',
  ]),
  outside('cobrança', [
    person,
    'Olá! Identificamos uma fatura em aberto da sua internet. Para segunda via digite 1.',
  ]),
  outside('vendedor', [
    person,
    'Olá, tudo bem? Trabalho com marketing para clínicas e queria apresentar uma proposta para aumentar seus pacientes',
  ]),
  outside(
    'amigo agradece um evento',
    [pro, 'Foi demais tocar com vocês sábado'],
    [person, 'Gratidão mais uma vez, irmão! Bora marcar outro encontro, traz o teu moleque'],
  ),
  outside(
    'acerto entre amigos',
    [pro, 'Fechou, depois a gente acerta a parte do som'],
    [person, 'Bom dia irmão! Tá feito 🙏'],
    [person, 'Gratidão mais uma vez'],
  ),
  clinic(
    'paciente agradece e acerta',
    [pro, 'São 250 a sessão, pode ser no pix'],
    [person, 'Tá feito irmão, gratidão 🙏'],
  ),
  clinic('não consegue ir', [person, 'Cara, não vou conseguir hoje de novo, muita correria']),
  clinic('oi', [person, 'Oi']),
  clinic('bom dia pelo nome', [person, 'Bom dia Rafael. Tudo bem?']),
  clinic('preço', [person, 'Quais os valores dos serviços?']),
  clinic('intimidade e horário', [person, 'fala irmão, blz? tem uma vaga hj depois das 18?']),
  clinic('trabalha depois do réveillon', [
    person,
    'Olá Rafael, bom dia. Vc trabalhará na semana depois do réveillon?',
  ]),
  clinic('pescoço travado', [
    person,
    'mano do céu, meu pescoço travou, muito estresse, passando por muita coisa',
  ]),
  clinic('chegou', [person, 'Cheguei, tô aqui na frente']),
  clinic('esqueceu a consulta', [
    person,
    'me desculpa cara, eu tinha certeza que hoje era terça, tava viajando, desculpa não ter falado nada',
  ]),
  clinic('pix da consulta', [person, 'Me passa teu pix?']),
  clinic('festas e volta', [person, 'Feliz Natal!! Depois das festas quero voltar, tô toda torta']),
  clinic('outro especialista', [person, 'Oii Rafael, conhece algum ortopedista de joelho?']),
  clinic(
    'amigo que virou paciente',
    [pro, 'Bora surfar sábado?'],
    [person, 'Bora! Mas antes preciso que tu dê um jeito nas minhas costas, tem horário sexta?'],
  ),
  clinic(
    'responde ao lembrete',
    [system, 'Lembrete: sua sessão é amanhã às 16h. Pode confirmar que você vem?'],
    [person, 'vou sim, obrigado e boas festas pra vocês'],
  ),
  clinic('você vai sábado', [person, 'Oi você vai sábado?']),
  clinic('indicação', [person, 'Oi, a Carla me passou teu contato']),
  clinic(
    'segue o agendamento',
    [person, 'quero marcar'],
    [ai, 'Tenho terça às 9h ou às 10h, qual fica melhor?'],
    [person, 'deixa eu ver com meu marido, a gente vai pra praia nesse dia'],
  ),
];

/** Read once, after the wording and the threshold are fixed. */
export const HOLDOUT: OutsideCase[] = [
  outside('futebol', [person, 'e aí, viu o jogo ontem? que golaço']),
  outside('ano novo em família', [
    person,
    'Filho, tu vai trazer a sobremesa no dia 31? A tia vem também',
  ]),
  outside('código do banco', [person, 'Seu código de verificação é 482913. Não compartilhe.']),
  outside('robô de menu', [
    person,
    'Bem-vindo à Central! Escolha uma opção: 1 - Financeiro 2 - Suporte 3 - Falar com atendente',
  ]),
  outside('corrente', [person, 'Repasse para 10 amigos especiais e receba uma benção hoje 🙏✨']),
  outside(
    'oficina do carro do profissional',
    [pro, 'Boa tarde, meu carro ficou pronto?'],
    [person, 'Boa tarde! Fica pronto amanhã às 15h, pode vir buscar. Ficou 480 reais'],
  ),
  outside(
    'dentista do profissional',
    [pro, 'Oi, preciso remarcar minha limpeza'],
    [person, 'Oi! Temos quinta às 10h ou às 11h, qual prefere?'],
  ),
  outside('prancha', [person, 'mano a prancha que tu queria tá à venda, 900 pila, corre']),
  outside('áudio de festas', [
    person,
    'Compadre, passando aqui pra te desejar boas festas, que o Divino Mestre traga paz e prosperidade pra você e sua família',
  ]),
  outside('síndico', [
    person,
    'Boa tarde vizinho, amanhã vão fechar a água do prédio das 9h ao meio-dia',
  ]),
  outside(
    'pet',
    [pro, 'como tá o cachorro?'],
    [person, 'melhorou, já tá comendo. tu passa aqui hoje buscar ele?'],
  ),
  outside('fornecedor', [
    person,
    'Olá, aqui é da Maca Forte. A maca que você encomendou sai para entrega na quinta',
  ]),
  clinic('ola', [person, 'Ola']),
  clinic('tudo certo pra hoje', [person, 'Rafael, bom dia. Tudo certo pra hoje?']),
  clinic('boa tarde tudo bem', [person, 'Boa tarde! Tudo bem?']),
  clinic('conseguiu horário', [person, 'Conseguiu um horário kk']),
  clinic('trocar sessão', [
    person,
    'Oi Rafael, tu consegue trocar minha sessão de amanhã pra quarta? senão a gente joga pra semana que vem',
  ]),
  clinic('dor em gíria', [person, 'véi to todo quebrado, dormi mal e a lombar foi pro saco']),
  clinic('onde fica', [person, 'onde é que tu atende mesmo?']),
  clinic('comprovante', [person, 'fiz o pix de 250 agora, confere aí']),
  clinic('para a mãe', [person, 'Oi querido, tu atende idoso? É pra minha mãe']),
  clinic('atraso', [person, 'amigo, trânsito parado na ponte, chego uns 15 min depois']),
  clinic('elogio', [person, 'Cara, tô ótimo depois de ontem, valeu demais!!']),
  clinic('convênio', [person, 'vcs aceitam unimed?']),
  clinic(
    'conversa pessoal antiga, assunto novo',
    [pro, 'feliz natal!!'],
    [person, 'feliz natal, beijo nas crianças'],
    [person, 'ei, quanto tu cobra a acupuntura?'],
  ),
  clinic(
    'aceita o que o profissional propôs',
    [pro, 'Consegue vir quinta às 15h?'],
    [person, 'consigo sim, até lá, manda um abraço pra família'],
  ),
  clinic('número errado?', [person, 'Oi, é da quiropraxia?']),
  clinic('ligação', [person, 'posso te ligar?']),
];
