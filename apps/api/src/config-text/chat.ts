import { Task, type AiGateway } from '@app/ai';
import {
  acceptChanges,
  changeLink,
  chatTurnSchema,
  clientChanges,
  describeChange,
  isClientChange,
  isTalkChange,
  isVisitChange,
  talkChanges,
  withOfficial,
  replyIsBacked,
  SCREEN_LINK,
  type Change,
  type ChatList,
  type ChatTurn,
  type ConfigGap,
  type ConfigState,
  type ScreenLink,
  withDigits,
} from '@app/core';
import { seen, type Answered, type Results } from './looks.ts';
import { visitChanges, type FreeTimes } from './visits.ts';
import { configFacts } from './facts.ts';
import { ChatRole, CONFIG_INSTRUCTIONS, configInput, type ChatLine } from './instructions.ts';

// H-276: one turn of the settings chat. The model writes the reply and the changes; the code
// drops any change the owner's words do not back and any reply with a number of its own.

/** The change failed a check: ask for the exact value instead of showing a half-right card. */
const ASK_AGAIN =
  'Quero ter certeza antes de preparar essa mudança. Pode me dizer de novo, com o dia, o serviço ou o valor exato?';
const NOTHING_YET =
  'Ainda não mudei nada. Me diga o que você quer ajustar e eu preparo para você conferir.';
const SEE_BELOW = 'Está logo abaixo.';
const CHECK_CARD = 'Preparei a mudança. Confira abaixo e toque em Aplicar.';

export interface TurnInput {
  gateway: AiGateway;
  tenantId: string;
  state: ConfigState;
  gaps: readonly ConfigGap[];
  lines: readonly ChatLine[];
  /** The free times of a day, from the real agenda. */
  free: FreeTimes;
  results: Results;
}

/** A CPF is typed in the card (H-289); one typed in the conversation does not reach the model. */
const CPF = /\d{3}\.\d{3}\.\d{3}-\d{2}|(?<=cpf\D{0,12})\d{11}(?!\d)/gi;
const withoutCpf = (text: string): string => text.replace(CPF, '(CPF)');

const ownerWords = (lines: readonly ChatLine[]): string =>
  withDigits(
    lines
      .filter((line) => line.role === ChatRole.owner)
      .map((line) => line.text)
      .join('\n'),
  );

export async function chatTurn(input: TurnInput) {
  const { gateway, tenantId, state, gaps, free, results } = input;
  const lines = input.lines.map((line) => ({ ...line, text: withoutCpf(line.text) }));
  const facts = configFacts(state, gaps);
  const raw = await gateway.extract({
    tenantId,
    task: Task.configText,
    instructions: CONFIG_INSTRUCTIONS,
    input: configInput(facts, lines),
    schema: chatTurnSchema,
  });
  return checked(raw, { state, facts, free, results, text: ownerWords(lines) });
}

const kindsOf = ({ changes }: ChatTurn): string[] => changes.map((change) => change.kind);

interface Checks {
  state: ConfigState;
  facts: string;
  text: string;
  free: FreeTimes;
  results: Results;
}

/** Clients, appointments, conversations and charges the owner named, found by the code. */
async function resolved({ changes, look }: ChatTurn, checks: Checks) {
  const { state, text, free } = checks;
  const about = clientChanges(changes, { text, state });
  const visits = await visitChanges(changes, { text, state, free });
  const talks = talkChanges(changes, { text, state });
  const { notes, links, ...shown } = await seen(look, checks);
  return {
    changes: [...about.changes, ...visits.changes, ...talks.changes],
    notes: [...about.notes, ...visits.notes, ...talks.notes, ...notes],
    links: [...talks.links, ...links],
    ...shown,
  };
}

interface Answer {
  changes: Change[];
  notes: string[];
  links: ScreenLink[];
  lists: ChatList[];
  answers: Answered[];
}

/** The model's words only when the numbers are backed and there is something they can point to. */
function replyText(
  raw: ChatTurn,
  { changes, notes, links, lists, answers }: Answer,
  known: string,
): string {
  const below = links.length + lists.length + answers.length > 0;
  const something = changes.length > 0 || below;
  const plain = changes.length > 0 ? CHECK_CARD : NOTHING_YET;
  const fallback = below && changes.length === 0 ? SEE_BELOW : plain;
  const said = replyIsBacked(raw.reply, known) ? raw.reply : fallback;
  // Only notes left: the model's "confira o cartão" would point to a card that is not there.
  return [...(something || notes.length === 0 ? [said] : []), ...notes].join('\n\n');
}

const isFoundByName = (change: ChatTurn['changes'][number]): boolean =>
  isClientChange(change) || isVisitChange(change) || isTalkChange(change);

async function checked(raw: ChatTurn, checks: Checks) {
  const { state, facts, text } = checks;
  const others = raw.changes.filter((change) => !isFoundByName(change));
  const accepted = acceptChanges(others, { text, state });
  const found = await resolved(raw, checks);
  const screens = raw.screens.map((screen) => SCREEN_LINK[screen]);
  const links = [...new Set([...found.links, ...screens])];
  const official = withOfficial(accepted ?? [], state);
  const changes = [...found.changes, ...official.changes];
  const notes = [...found.notes, ...official.notes];
  const refused = others.length > 0 && !accepted;
  const nothing = changes.length === 0 && notes.length === 0;
  if (refused || (raw.changes.length > 0 && nothing))
    return { reply: ASK_AGAIN, changes: [], links, lists: [], answers: [], refused: kindsOf(raw) };
  const shown = changes.map((change) => ({
    change,
    ...describeChange(change, state),
    link: changeLink(change, state),
  }));
  return {
    reply: replyText(raw, { ...found, notes, changes }, `${facts}\n${text}`),
    changes: shown,
    // The card itself opens the screens of its changes.
    links: links.filter((link) => !shown.some((one) => one.link === link)),
    lists: found.lists,
    answers: found.answers,
    /** What was asked and could not be prepared: counted, never shown (H-285). */
    refused: raw.changes.length > 0 && changes.length === 0 ? kindsOf(raw) : [],
  };
}
