import {
  DepositAmountKind,
  MAX_HOLD_MINUTES,
  MAX_PERCENT,
  MIN_HOLD_MINUTES,
  MIN_PERCENT,
  DepositMethod,
  PrepaymentMode,
} from '@app/core';
import * as z from 'zod';

// H-52, H-85: the body of PUT /api/deposits/settings. The Pix receiver is required whenever
// something is charged ahead; with prepayment off it may stay blank.

const MAX_NAME = 60;
const MAX_CITY = 40;
const MAX_POLICY = 500;
const MAX_DEPOSIT_CENTS = 1_000_000;

const cents = z.int().min(1).max(MAX_DEPOSIT_CENTS).nullable();
const percent = z.int().min(MIN_PERCENT).max(MAX_PERCENT).nullable();

export const depositSettingsBody = z
  .object({
    mode: z.enum(PrepaymentMode),
    amountKind: z.enum(DepositAmountKind),
    fixedCents: cents,
    percent,
    required: z.boolean(),
    methods: z.array(z.enum(DepositMethod)).min(1),
    pixKey: z.string().trim(),
    receiverName: z.string().trim().max(MAX_NAME),
    city: z.string().trim().max(MAX_CITY),
    holdMinutes: z.int().min(MIN_HOLD_MINUTES).max(MAX_HOLD_MINUTES),
    refundPolicy: z.string().trim().max(MAX_POLICY).nullable().optional(),
    services: z.array(
      z
        .object({ id: z.uuid(), depositCents: cents, depositPercent: percent })
        .refine((one) => one.depositCents === null || one.depositPercent === null),
    ),
  })
  .strict()
  .refine(
    (body) =>
      body.mode === PrepaymentMode.none || Boolean(body.pixKey && body.receiverName && body.city),
  );

export type DepositSettingsBody = z.infer<typeof depositSettingsBody>;
