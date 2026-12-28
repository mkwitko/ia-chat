export const FIELD_ID = 'config-chat-field';

/** After the sentence is in: the cursor waits at its end. */
export function focusField(): void {
  requestAnimationFrame(() => {
    const field = document.getElementById(FIELD_ID);
    if (!(field instanceof HTMLTextAreaElement)) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  });
}
