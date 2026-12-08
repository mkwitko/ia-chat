import { describe, expect, it, vi } from 'vitest';
import { FakeEvent, fakeDepositProvider } from './fake-provider.ts';
import { DepositMethod } from './prepayment.ts';
import { WebhookOutcome, handleDepositWebhook } from './webhook.ts';

const SECRET = 'segredo-ficticio';
const PAID_AT = '2027-01-01T12:10:00.000Z';
const paid = { event: FakeEvent.paid, reference: 'pay-1', amountCents: 5_000, paidAt: PAID_AT };

describe('handleDepositWebhook', () => {
  const provider = fakeDepositProvider(SECRET);
  const webhook = provider.webhook;
  if (!webhook) throw new Error('fake provider has a webhook');

  it('hands a signed confirmation to confirm', async () => {
    const confirm = vi.fn(() => Promise.resolve('confirmed'));
    const result = await handleDepositWebhook({ webhook, request: provider.event(paid), confirm });
    expect(result).toEqual({ outcome: WebhookOutcome.handled, confirmation: 'confirmed' });
    expect(confirm).toHaveBeenCalledWith({
      reference: 'pay-1',
      amountCents: 5_000,
      paidAt: new Date(PAID_AT),
    });
  });

  it('refuses a bad signature before reading the body', async () => {
    const confirm = vi.fn();
    const forged = fakeDepositProvider('outro').event(paid);
    const result = await handleDepositWebhook({ webhook, request: forged, confirm });
    expect(result.outcome).toBe(WebhookOutcome.badSignature);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('ignores events that are not a payment', async () => {
    const confirm = vi.fn();
    const request = provider.event({ ...paid, event: FakeEvent.created });
    const result = await handleDepositWebhook({ webhook, request, confirm });
    expect(result.outcome).toBe(WebhookOutcome.ignored);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('records the charge with method, deadline and reference', async () => {
    const request = {
      amountCents: 5_000,
      reference: 'pay-2',
      method: DepositMethod.pix,
      expiresAt: null,
    };
    await provider.createCharge(request);
    expect(provider.charges).toContainEqual(request);
  });
});
