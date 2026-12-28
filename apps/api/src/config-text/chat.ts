import { Task, type AiGateway } from '@app/ai';
import {
  acceptChanges,
  changeLink,
  chatTurnSchema,
  clientChanges,
  describeChange,
  isClientChange,
  replyIsBacked,
  SCREEN_LINK,
  type ChatTurn,
  type ConfigGap,
  type ConfigState,
  withDigits,
} from '@app/core';
import { configFacts } from './facts.ts';
import { ChatRole, CONFIG_INSTRUCTIONS, configInput, type ChatLine } from './instructions.ts';

// H-276: one turn of the settings chat. The model writes the reply and the changes; the code
// drops any change the owner's words do not back and any reply with a number of its own.

/** The change failed a check: ask for the exact value instead of showing a half-right card. */
const ASK_AGAIN =
  'Quero ter certeza antes de preparar essa mudança. Pode me dizer de novo, com o dia, o serviço ou o valor exato?';
const NOTHING_YET =
  'Ainda não mudei nada. Me diga o que você quer ajustar e eu preparo para você conferir.';
const CHECK_CARD = 'Preparei a mudança. Confira abaixo e toque em Aplicar.';

export interface TurnInput {
  gateway: AiGateway;
  tenantId: string;
  state: ConfigState;
  gaps: readonly ConfigGap[];
  lines: readonly ChatLine[];
}

const ownerWords = (lines: readonly ChatLine[]): string =>
  withDigits(
    lines
      .filter((line) => line.role === ChatRole.owner)
      .map((line) => line.text)
      .join('\n'),
  );

export async function chatTurn({ gateway, tenantId, state, gaps, lines }: TurnInput) {
  const facts = configFacts(state, gaps);
  const raw = await gateway.extract({
    tenantId,
    task: Task.configText,
    instructions: CONFIG_INSTRUCTIONS,
    input: configInput(facts, lines),
    schema: chatTurnSchema,
  });
  return checked(raw, { state, facts, text: ownerWords(lines) });
}

const kindsOf = ({ changes }: ChatTurn): string[] => changes.map((change) => change.kind);

interface Checks {
  state: ConfigState;
  facts: string;
  text: string;
}

function checked(raw: ChatTurn, { state, facts, text }: Checks) {
  const links = [...new Set(raw.screens)].map((screen) => SCREEN_LINK[screen]);
  const others = raw.changes.filter((change) => !isClientChange(change));
  const accepted = acceptChanges(others, { text, state });
  // H-284, H-286: the names the owner said, found in the client list by the code.
  const about = clientChanges(raw.changes, { text, state });
  const changes = [...about.changes, ...(accepted ?? [])];
  const refused = others.length > 0 && !accepted;
  const nothing = changes.length === 0 && about.notes.length === 0;
  if (refused || (raw.changes.length > 0 && nothing))
    return { reply: ASK_AGAIN, changes: [], links, refused: kindsOf(raw) };
  const backed = replyIsBacked(raw.reply, `${facts}\n${text}`);
  const fallback = changes.length > 0 ? CHECK_CARD : NOTHING_YET;
  const said = backed ? raw.reply : fallback;
  // Only notes left: the model's "confira o cartão" would point to a card that is not there.
  const lead = changes.length > 0 || about.notes.length === 0 ? [said] : [];
  const refusedKinds = raw.changes.length > 0 && changes.length === 0 ? kindsOf(raw) : [];
  const shown = changes.map((change) => ({
    change,
    ...describeChange(change, state),
    link: changeLink(change, state),
  }));
  return {
    reply: [...lead, ...about.notes].join('\n\n'),
    changes: shown,
    // The card itself opens the screens of its changes.
    links: links.filter((link) => !shown.some((one) => one.link === link)),
    /** What was asked and could not be prepared: counted, never shown (H-285). */
    refused: refusedKinds,
  };
}
