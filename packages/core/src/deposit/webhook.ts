import type { DepositConfirmation, DepositWebhook, WebhookRequest } from './provider.ts';

// H-85 (spec 05): the provider-agnostic webhook path. The route (added with the first provider
// that has webhooks) resolves the tenant from the provider account, then calls this. The
// signature is checked before anything is read; the confirmation goes to `confirm`, which is
// `confirmDepositByReference` (packages/db): idempotent by reference, with the amount checked.

export const WebhookOutcome = {
  badSignature: 'bad_signature',
  ignored: 'ignored',
  handled: 'handled',
} as const;
export type WebhookOutcome = (typeof WebhookOutcome)[keyof typeof WebhookOutcome];

export interface WebhookResult<T> {
  outcome: WebhookOutcome;
  /** What `confirm` answered, when the event was a confirmation. */
  confirmation?: T;
}

export async function handleDepositWebhook<T>(input: {
  webhook: DepositWebhook;
  request: WebhookRequest;
  confirm: (confirmation: DepositConfirmation) => Promise<T>;
}): Promise<WebhookResult<T>> {
  const { webhook, request, confirm } = input;
  if (!webhook.verify(request)) return { outcome: WebhookOutcome.badSignature };
  const confirmation = webhook.parse(request);
  if (!confirmation) return { outcome: WebhookOutcome.ignored };
  return { outcome: WebhookOutcome.handled, confirmation: await confirm(confirmation) };
}
