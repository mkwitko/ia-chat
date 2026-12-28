import { Task, type AiGateway } from '@app/ai';
import {
  acceptChanges,
  changeLink,
  chatTurnSchema,
  clientChanges,
  describeChange,
  isClientChange,
  isVisitChange,
  withOfficial,
  replyIsBacked,
  SCREEN_LINK,
  type Change,
  type ChatList,
  type ChatTurn,
  type ConfigGap,
  type ConfigState,
  withDigits,
} from '@app/core';
import { lookUp, visitChanges, type FreeTimes } from './visits.ts';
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
}

const ownerWords = (lines: readonly ChatLine[]): string =>
  withDigits(
    lines
      .filter((line) => line.role === ChatRole.owner)
      .map((line) => line.text)
      .join('\n'),
  );

export async function chatTurn({ gateway, tenantId, state, gaps, lines, free }: TurnInput) {
  const facts = configFacts(state, gaps);
  const raw = await gateway.extract({
    tenantId,
    task: Task.configText,
    instructions: CONFIG_INSTRUCTIONS,
    input: configInput(facts, lines),
    schema: chatTurnSchema,
  });
  return checked(raw, { state, facts, free, text: ownerWords(lines) });
}

const kindsOf = ({ changes }: ChatTurn): string[] => changes.map((change) => change.kind);

interface Checks {
  state: ConfigState;
  facts: string;
  text: string;
  free: FreeTimes;
}

/** Clients and appointments the owner named, found by the code (H-284, H-286, H-287). */
async function resolved({ changes, look }: ChatTurn, { state, text, free }: Checks) {
  const about = clientChanges(changes, { text, state });
  const visits = await visitChanges(changes, { text, state, free });
  const seen = await lookUp(look, { state, free });
  return {
    changes: [...about.changes, ...visits.changes],
    notes: [...about.notes, ...visits.notes, ...seen.notes],
    lists: seen.lists,
  };
}

interface Answer {
  changes: Change[];
  notes: string[];
  lists: ChatList[];
}

/** The model's words only when the numbers are backed and there is something they can point to. */
function replyText(raw: ChatTurn, { changes, notes, lists }: Answer, known: string): string {
  const something = changes.length > 0 || lists.length > 0;
  const plain = changes.length > 0 ? CHECK_CARD : NOTHING_YET;
  const fallback = lists.length > 0 && changes.length === 0 ? SEE_BELOW : plain;
  const said = replyIsBacked(raw.reply, known) ? raw.reply : fallback;
  // Only notes left: the model's "confira o cartão" would point to a card that is not there.
  return [...(something || notes.length === 0 ? [said] : []), ...notes].join('\n\n');
}

async function checked(raw: ChatTurn, checks: Checks) {
  const { state, facts, text } = checks;
  const links = [...new Set(raw.screens)].map((screen) => SCREEN_LINK[screen]);
  const others = raw.changes.filter((change) => !isClientChange(change) && !isVisitChange(change));
  const accepted = acceptChanges(others, { text, state });
  const found = await resolved(raw, checks);
  const official = withOfficial(accepted ?? [], state);
  const changes = [...found.changes, ...official.changes];
  const notes = [...found.notes, ...official.notes];
  const refused = others.length > 0 && !accepted;
  const nothing = changes.length === 0 && notes.length === 0;
  if (refused || (raw.changes.length > 0 && nothing))
    return { reply: ASK_AGAIN, changes: [], links, lists: [], refused: kindsOf(raw) };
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
    /** What was asked and could not be prepared: counted, never shown (H-285). */
    refused: raw.changes.length > 0 && changes.length === 0 ? kindsOf(raw) : [],
  };
}
