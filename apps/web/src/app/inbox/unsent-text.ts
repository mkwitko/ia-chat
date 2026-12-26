// Replies typed and not sent yet, one per conversation. In memory only: they can carry health
// information, so they never reach the browser's storage.
const kept = new Map<string, string>();

export const unsentText = {
  of: (conversationId: string): string => kept.get(conversationId) ?? '',
  keep(conversationId: string, text: string): void {
    if (text) kept.set(conversationId, text);
    else kept.delete(conversationId);
  },
};
