import { createHmac, timingSafeEqual } from 'node:crypto';
import * as z from 'zod';
import { DepositMethod } from './prepayment.ts';
import type { DepositProvider, DepositRequest, WebhookRequest } from './provider.ts';

// H-85: a provider that confirms by webhook, for tests only. It signs the body with HMAC-SHA256
// in `x-fake-signature`, like real providers do, so the signature check is exercised.

export const FAKE_PROVIDER = 'fake';
export const FAKE_SIGNATURE_HEADER = 'x-fake-signature';
export const FakeEvent = { paid: 'paid', created: 'created' } as const;

const eventSchema = z.object({
  event: z.enum([FakeEvent.paid, FakeEvent.created]),
  reference: z.string(),
  amountCents: z.int(),
  paidAt: z.iso.datetime(),
});
export type FakeEventBody = z.infer<typeof eventSchema>;

const HMAC = 'sha256';
const HEX = 'hex';
const sign = (secret: string, body: string) => createHmac(HMAC, secret).update(body).digest(HEX);

function signatureMatches(secret: string, request: WebhookRequest): boolean {
  const given = request.headers[FAKE_SIGNATURE_HEADER];
  if (typeof given !== 'string') return false;
  const expected = Buffer.from(sign(secret, request.rawBody));
  const received = Buffer.from(given);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export interface FakeDepositProvider extends DepositProvider {
  charges: DepositRequest[];
  /** A webhook request as the fake provider would send it. */
  event(body: FakeEventBody): WebhookRequest;
}

export function fakeDepositProvider(secret: string): FakeDepositProvider {
  const charges: DepositRequest[] = [];
  return {
    name: FAKE_PROVIDER,
    methods: [DepositMethod.pix, DepositMethod.card],
    confirmsAutomatically: true,
    charges,
    createCharge: (request) => {
      charges.push(request);
      return Promise.resolve({
        copyPaste: `fake:${request.reference}`,
        providerChargeId: request.reference,
      });
    },
    webhook: {
      verify: (request) => signatureMatches(secret, request),
      parse: (request) => {
        const body = eventSchema.parse(JSON.parse(request.rawBody));
        if (body.event !== FakeEvent.paid) return null;
        return {
          reference: body.reference,
          amountCents: body.amountCents,
          paidAt: new Date(body.paidAt),
        };
      },
    },
    event: (body) => {
      const rawBody = JSON.stringify(body);
      return { headers: { [FAKE_SIGNATURE_HEADER]: sign(secret, rawBody) }, rawBody };
    },
  };
}
