import { MessageAuthor } from '@app/db';
import type { SaidLine } from '../../src/agent/looks-personal.ts';

// H-307: what awaits-answer.ts asks Jev. Fictitious conversations the professional stopped answering.

const { human: pro, patient: person, ai } = MessageAuthor;
type Said = [author: MessageAuthor, text: string];
const ASKED_HIM = 'Vou confirmar com o profissional.';
export interface AwaitsCase {
  said: Said[];
  /** true: a question or a request the assistant should answer. */
  awaits: boolean;
}
export const linesOf = ({ said }: AwaitsCase): SaidLine[] =>
  said.map(([author, text]) => ({ author, text }));

const answer = (...said: Said[]): AwaitsCase => ({ said, awaits: true });
const quiet = (...said: Said[]): AwaitsCase => ({ said, awaits: false });

/** The wording and the threshold are chosen on these. */
export const DEV: AwaitsCase[] = [
  answer([pro, 'Qual dia fica bom?'], [person, 'consigo na sexta de manhã?']),
  answer([pro, 'Oi, tudo bem?'], [person, 'tudo! queria marcar uma sessão essa semana']),
  answer([pro, 'Melhorou?'], [person, 'melhorei sim! quanto é o pacote?']),
  answer([pro, 'Te espero amanhã'], [person, 'não vou conseguir ir amanhã, dá pra trocar o dia']),
  answer([ai, ASKED_HIM], [person, 'e qual o endereço daí?']),
  answer([pro, 'Bom dia'], [person, 'bom dia, tem horário hoje? to com dor na lombar']),
  answer([pro, 'Semana que vem eu volto'], [person, 'ok! então me marca na terça à tarde']),
  answer([pro, 'Feliz ano novo!'], [person, 'pra vc também! vocês aceitam cartão?']),
  quiet([pro, 'Te espero amanhã às 15h'], [person, 'show, estarei aí']),
  quiet([pro, 'Consegue vir quinta às 15h?'], [person, 'consigo sim, até lá']),
  quiet([pro, 'Como ficou a coluna?'], [person, 'bem melhor, dormi a noite toda']),
  quiet([pro, 'Me manda o exame quando puder'], [person, 'mando mais tarde, tô no trabalho']),
  quiet([ai, ASKED_HIM], [person, 'tá, fico no aguardo']),
  quiet([pro, 'Boa viagem!'], [person, 'kkkk valeu, a praia tá cheia demais']),
  quiet([pro, 'Pode pagar na hora'], [person, 'já fiz o pix agora']),
  quiet([pro, 'Viu o jogo ontem?'], [person, 'vi, que sofrimento. tu acha que eles sobem?']),
  quiet([pro, 'Qual seu nome completo?'], [person, 'Carlos Exemplo da Silva']),
  quiet([pro, 'Vou ver e te falo'], [person, 'sem pressa, quando puder me avisa']),
];

/** Read once, after the choice. */
export const HOLDOUT: AwaitsCase[] = [
  answer([pro, 'Boa tarde!'], [person, 'boa tarde, atende sábado?']),
  answer([pro, 'Qualquer coisa me chama'], [person, 'quero cancelar a de quinta por favor']),
  answer([pro, 'Era 9h né'], [person, 'isso. mas consigo ir mais tarde, umas 11h?']),
  answer([ai, 'Ele responde por aqui.'], [person, 'enquanto isso, qual o valor da avaliação']),
  answer([pro, 'Oi'], [person, 'oi, minha mãe queria uma consulta também, como faz?']),
  answer([pro, 'Tamo junto'], [person, 'onde eu estaciono quando for aí?']),
  quiet([pro, 'Evita pegar peso'], [person, 'pode deixar, vou me cuidar']),
  quiet([pro, 'Amanhã te passo o horário'], [person, 'combinado, tô esperando']),
  quiet([pro, 'Chegou bem?'], [person, 'cheguei sim, trânsito horrível']),
  quiet(
    [pro, 'Abraço na família'],
    [person, 'eles mandaram outro! churrasco domingo aqui em casa'],
  ),
  quiet([pro, 'Manda a foto da carteirinha'], [person, 'não achei ainda, procuro em casa']),
  quiet([pro, 'Fechou 16h'], [person, 'perfeito, vou sair do trabalho direto']),
];
