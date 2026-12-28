import { Task, type AiGateway } from '@app/ai';
import {
  acceptChanges,
  changeLink,
  chatTurnSchema,
  describeChange,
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

interface Checks {
  state: ConfigState;
  facts: string;
  text: string;
}

function checked(raw: ChatTurn, { state, facts, text }: Checks) {
  const links = [...new Set(raw.screens)].map((screen) => SCREEN_LINK[screen]);
  const changes = acceptChanges(raw.changes, { text, state });
  if (raw.changes.length > 0 && !changes) return { reply: ASK_AGAIN, changes: [], links };
  const backed = replyIsBacked(raw.reply, `${facts}\n${text}`);
  const fallback = changes ? CHECK_CARD : NOTHING_YET;
  const shown = (changes ?? []).map((change) => ({
    change,
    ...describeChange(change, state),
    link: changeLink(change),
  }));
  return {
    reply: backed ? raw.reply : fallback,
    changes: shown,
    // The card itself opens the screens of its changes.
    links: links.filter((link) => !shown.some((one) => one.link === link)),
  };
}
