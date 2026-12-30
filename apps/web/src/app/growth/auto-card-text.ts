import { messageOf, previewOf } from './auto-message-model';
import type { AutoKind, AutoMessagesView } from './auto-messages-api';
import { EDIT_PARAM, EditTarget, KIND_PARAM } from './edit-target';

export const editHere = (target: EditTarget) => `?${new URLSearchParams({ [EDIT_PARAM]: target })}`;
const withKind = (target: EditTarget, kind: string) =>
  `?${new URLSearchParams({ [EDIT_PARAM]: target, [KIND_PARAM]: kind })}`;
export const editText = (kind: AutoKind) => withKind(EditTarget.text, kind);
/** H-293: the page of one message, with its versions. */
export const messagePage = (key: string) => withKind(EditTarget.message, key);

/** What the client reads inside the 24 h window, with example values. */
export function textPreview(view: AutoMessagesView, kind: AutoKind): string {
  const message = messageOf(view, kind);
  return message ? previewOf(message, { examples: view.examples }) : '';
}
