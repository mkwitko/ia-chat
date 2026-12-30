import { TemplateKind } from '../reminders/template-kinds.ts';
import { templateProblems } from '../reminders/template-rules.ts';
import { ChangeKind, type Change } from './change.ts';
import { officialKey, type AnyMessageKey } from './message-texts.ts';
import type { ConfigState } from './state.ts';

// H-288: on the official WhatsApp, a message to someone who has not written for 24 hours goes out
// in the version Meta approved. Changing the text alone would leave that version as it was, so
// the code offers it too, as its own line of the card.

const CANNOT =
  'Esse texto não serve para a versão oficial do WhatsApp, a que vai para quem não escreve há mais de 24 horas: ela não aceita link nem preço e não começa nem termina com um dado da consulta. Essa versão continua como está.';

const isTemplate = (key: AnyMessageKey): key is Extract<AnyMessageKey, TemplateKind> =>
  Object.values<string>(TemplateKind).includes(key);
const available = (key: AnyMessageKey, { messages }: ConfigState): boolean =>
  messages.texts.some((one) => one.key === key);

export function withOfficial(
  changes: readonly Change[],
  state: ConfigState,
): { changes: Change[]; notes: string[] } {
  const added: Change[] = [];
  let refused = false;
  for (const change of changes) {
    if (change.kind !== ChangeKind.message || !isTemplate(change.key)) continue;
    const key = officialKey(change.key);
    if (!available(key, state)) continue;
    // Empty goes back to the default, which Meta already approved.
    if (change.text && templateProblems(change.key, change.text).length > 0) refused = true;
    else added.push({ kind: ChangeKind.message, key, text: change.text });
  }
  return { changes: [...changes, ...added], notes: refused ? [CANNOT] : [] };
}
