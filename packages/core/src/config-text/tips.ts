import * as z from 'zod';
import { Feature } from '../features.ts';
import { ReplyLength } from '../tone/tone.ts';
import { ChangeKind } from './change.ts';
import { ConfigScreen, SCREEN_LINK, type ScreenLink } from './screens.ts';
import type { ConfigState } from './state.ts';

// H-285: what the settings chat suggests by itself, from what is going wrong in the account. The
// rules are here, never the model's: no cost, and nothing changes until the owner asks and applies.

export const MAX_TIPS = 3;
const MIN_NO_SHOWS = 3;
const MIN_NEW_FACES = 2;
const MAX_QUOTE = 120;
const MAX_KEY = 80;
const TOO_LONG = 'too_long';

export interface ChatTip {
  /** What a dismissal is remembered by. */
  key: string;
  text: string;
  /** What goes to the field; ending in a space, the owner completes it. */
  prompt?: string;
  link?: ScreenLink;
}

export interface TipSignals {
  /** Kinds asked for and not solved lately: refused by the checks or discarded by the owner. */
  trouble: readonly ChangeKind[];
  /** Reasons of "Resposta errada", most frequent first. */
  ratings: readonly string[];
  unhappy: number;
  noShows: number;
  /** People with a visit ahead and none behind, when no client was ever marked. */
  newFaces: number;
  dismissed: ReadonlySet<string>;
}

export const tipKeySchema = z
  .string()
  .max(MAX_KEY)
  .regex(/^[a-z_]+(:[a-z0-9_-]+)?$/);

/** How to ask, for the kinds people get wrong; the others have no better wording to offer. */
const EXAMPLE: Readonly<Partial<Record<ChangeKind, { what: string; prompt: string }>>> = {
  [ChangeKind.availability]: { what: 'o horário', prompt: 'Terça eu atendo das 9h às 18h' },
  [ChangeKind.dateHours]: {
    what: 'o horário de uma data',
    prompt: 'No dia 24 atendo das 8h às 12h',
  },
  [ChangeKind.timeOff]: { what: 'a folga', prompt: 'Não atendo do dia 10 ao dia 15' },
  [ChangeKind.service]: { what: 'o preço', prompt: 'A sessão agora custa R$ ' },
  [ChangeKind.serviceAdd]: {
    what: 'o serviço novo',
    prompt: 'Novo serviço: nome, preço e duração: ',
  },
  [ChangeKind.discountAdd]: { what: 'o desconto', prompt: 'Desconto de 10% para ' },
  [ChangeKind.packageAdd]: { what: 'o pacote', prompt: 'Pacote de 10 sessões por R$ ' },
  [ChangeKind.message]: {
    what: 'a mensagem automática',
    prompt: 'O lembrete deve dizer: ',
  },
  [ChangeKind.clientMark]: {
    what: 'a marca de cliente',
    prompt: 'Já são meus clientes (nome completo ou telefone): ',
  },
  [ChangeKind.clientEdit]: {
    what: 'os dados do cliente',
    prompt: 'Ana Souza prefere ser atendida de manhã',
  },
  [ChangeKind.clientPackage]: {
    what: 'o pacote do cliente',
    prompt: 'Ana Souza comprou o pacote de 10 sessões por R$ ',
  },
  [ChangeKind.playbookAdd]: { what: 'a orientação', prompt: 'O assistente não deve ' },
};

const GENERIC_FIX = { fix: 'Quer dizer como ele deve agir?', prompt: 'Quando ' };
const WRONG_FACT = { fix: 'Qual é a informação certa?', prompt: 'O certo é ' };
const REASON: Readonly<Record<string, { fix: string; prompt: string }>> = {
  tone_off: { fix: 'Quer ajustar o jeito de ele falar?', prompt: 'O jeito de falar deve ser ' },
  asked_too_much: { fix: 'O que ele não deve perguntar?', prompt: 'Não pergunte ' },
  invented_fact: WRONG_FACT,
  wrong_price_or_time: WRONG_FACT,
};

const tip = (key: string, text: string, prompt: string): ChatTip => ({ key, text, prompt });

function troubleTips({ trouble }: TipSignals): ChatTip[] {
  return trouble.flatMap((kind) => {
    const example = EXAMPLE[kind];
    if (!example) return [];
    const text = `Não deu certo mudar ${example.what}? Tente pedir assim: "${example.prompt.trim()}"`;
    return [tip(`trouble:${kind}`, text, example.prompt)];
  });
}

function unansweredTip({ unanswered }: ConfigState): ChatTip[] {
  const [first] = unanswered;
  if (!first) return [];
  const question = first.question.slice(0, MAX_QUOTE);
  const times = first.count > 1 ? ` (${String(first.count)} vezes)` : '';
  const text = `Perguntaram${times} e o assistente não soube responder: "${question}"`;
  return [tip(`unanswered:${first.id}`, text, `Quando perguntarem "${question}", responda: `)];
}

function ratingTip({ ratings }: TipSignals, { tone }: ConfigState): ChatTip[] {
  const [reason] = ratings;
  if (!reason) return [];
  const key = `rating:${reason}`;
  if (reason === TOO_LONG)
    return tone.answers.length === ReplyLength.short
      ? []
      : [
          tip(
            key,
            'Você achou uma resposta longa demais. Quer respostas mais curtas?',
            'Quero respostas mais curtas',
          ),
        ];
  const { fix, prompt } = REASON[reason] ?? GENERIC_FIX;
  return [tip(key, `Você marcou uma resposta como errada. ${fix}`, prompt)];
}

function unhappyTip({ unhappy }: TipSignals): ChatTip[] {
  if (unhappy === 0) return [];
  const who = unhappy === 1 ? '1 cliente disse' : `${String(unhappy)} clientes disseram`;
  const text = `${who} que o atendimento poderia melhorar. Vale falar com a pessoa.`;
  return [{ key: 'unhappy', text, link: SCREEN_LINK[ConfigScreen.home] }];
}

function newFacesTip({ newFaces }: TipSignals): ChatTip[] {
  if (newFaces < MIN_NEW_FACES) return [];
  const text = `${String(newFaces)} pessoas com horário marcado aparecem como novas. Alguma já era sua cliente?`;
  return [tip('new_faces', text, 'Já são meus clientes: ')];
}

function noShowTip({ noShows }: TipSignals, { features }: ConfigState): ChatTip[] {
  const extra = features.find((one) => one.feature === Feature.noShowRiskReminder);
  if (noShows < MIN_NO_SHOWS || !extra?.included || extra.enabled) return [];
  const text = `Você teve ${String(noShows)} faltas em 30 dias. Quer um lembrete a mais para quem costuma faltar?`;
  return [tip('no_shows', text, 'Ligue o lembrete extra para quem costuma faltar')];
}

/** The most useful first: what just failed, what clients are waiting for, then improvements. */
export function chatTips(signals: TipSignals, state: ConfigState): ChatTip[] {
  return [
    ...troubleTips(signals).slice(0, 1),
    ...unansweredTip(state),
    ...ratingTip(signals, state),
    ...unhappyTip(signals),
    ...newFacesTip(signals),
    ...noShowTip(signals, state),
  ]
    .filter(({ key }) => !signals.dismissed.has(key))
    .slice(0, MAX_TIPS);
}
