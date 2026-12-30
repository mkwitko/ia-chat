import { messageOf, previewOf } from './auto-message-model';
import type { AutoKind, AutoMessagesView } from './auto-messages-api';
import { EDIT_PARAM, EditTarget, KIND_PARAM } from './edit-target';

export const editHere = (target: EditTarget) => `?${new URLSearchParams({ [EDIT_PARAM]: target })}`;
export const editText = (kind: AutoKind) =>
  `?${new URLSearchParams({ [EDIT_PARAM]: EditTarget.text, [KIND_PARAM]: kind })}`;

/** H-212: the text parts of a card, from what the server says about its message. */
export function textPart({ autoMessages }: { autoMessages: AutoMessagesView }, kind: AutoKind) {
  const message = messageOf(autoMessages, kind);
  if (!message) return { preview: '', own: false, texts: [], outside: null, buttons: null };
  return {
    preview: previewOf(message, { examples: autoMessages.examples }),
    own: message.custom !== null,
    texts: [{ kind, to: editText(kind) }],
    outside: message.outsideText,
    buttons: message.buttons,
  };
}
