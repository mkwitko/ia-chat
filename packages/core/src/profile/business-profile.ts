import * as z from 'zod';
import { RETURN_MAX_DAYS, RETURN_MIN_DAYS } from '../growth/return-alert.ts';

// M-04 (spec 11): the business profile. One JSON column on the tenant (`business_profile`),
// read by the assistant's prompt; prices of packages in whole cents, never from the model.

export const PaymentMethod = {
  pix: 'pix',
  credit: 'credit_card',
  debit: 'debit_card',
  cash: 'cash',
  transfer: 'bank_transfer',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

/** How the assistant and the panel name each payment method. */
export const PAYMENT_METHOD_LABEL: Readonly<Record<PaymentMethod, string>> = {
  [PaymentMethod.pix]: 'Pix',
  [PaymentMethod.credit]: 'cartão de crédito',
  [PaymentMethod.debit]: 'cartão de débito',
  [PaymentMethod.cash]: 'dinheiro',
  [PaymentMethod.transfer]: 'transferência bancária',
};

/** H-301: what the assistant may do with a move asked for after its deadline; absent: nothing. */
export const LateMove = { no: 'no', sameDay: 'same_day', anyDay: 'any_day' } as const;
export type LateMove = (typeof LateMove)[keyof typeof LateMove];

/** H-312: who answers what is not about the clinic: the professional, or a kind no. */
export const OutsideAnswer = { pass: 'pass', decline: 'decline' } as const;
export type OutsideAnswer = (typeof OutsideAnswer)[keyof typeof OutsideAnswer];
/** Without a choice: a friend's request goes to the professional, a seller hears a no. */
export const OUTSIDE_DEFAULT = {
  personalMatters: OutsideAnswer.pass,
  salesOffers: OutsideAnswer.decline,
} as const;

/** Owner, 02/12/2026 (H-70): where the work happens. */
export const ServiceFormat = {
  inPerson: 'in_person',
  online: 'online',
  home: 'home',
} as const;
export type ServiceFormat = (typeof ServiceFormat)[keyof typeof ServiceFormat];

/** How the assistant and the panel name each service format. */
export const SERVICE_FORMAT_LABEL: Readonly<Record<ServiceFormat, string>> = {
  [ServiceFormat.inPerson]: 'presencial',
  [ServiceFormat.online]: 'online',
  [ServiceFormat.home]: 'a domicílio',
};

export const PROFILE_LIMITS = {
  text: 600,
  short: 120,
  outside: 300,
  url: 300,
  welcome: 1_000,
  packages: 20,
  areas: 10,
  packageName: 80,
  packageSessions: 100,
  noticeMinutes: 10_080, // a week
} as const;

const HTTP_URL = /^https?:\/\//i;
const optionalText = (max: number) => z.string().trim().max(max).optional();
const httpUrl = z.url().max(PROFILE_LIMITS.url).regex(HTTP_URL).optional();

export const packageSchema = z
  .object({
    name: z.string().trim().min(1).max(PROFILE_LIMITS.packageName),
    priceCents: z.int().min(0),
    /** Sessions in the package; with it, the client's balance can be counted (research 09 #7). */
    sessions: z.int().min(1).max(PROFILE_LIMITS.packageSessions).optional(),
    /**
     * H-135: the professional's "lembrar de voltar depois de N dias" once the last session of
     * the package is used (extends H-104). Never suggested by the model.
     */
    returnAfterDays: z.int().min(RETURN_MIN_DAYS).max(RETURN_MAX_DAYS).optional(),
  })
  .strict();
export type BusinessPackage = z.infer<typeof packageSchema>;

export const businessProfileSchema = z
  .object({
    description: optionalText(PROFILE_LIMITS.text),
    /** The main area's own name when it is not in the list ("Outra área", H-68). */
    mainArea: optionalText(PROFILE_LIMITS.short),
    /** Other areas besides the main specialty (onboarding step 1), picked or typed by the owner. */
    areas: z
      .array(z.string().trim().min(1).max(PROFILE_LIMITS.short))
      .max(PROFILE_LIMITS.areas)
      .default([]),
    phone: optionalText(PROFILE_LIMITS.short),
    website: httpUrl,
    social: optionalText(PROFILE_LIMITS.url),
    /** Other networks besides Instagram (Facebook, TikTok, LinkedIn...), free text. */
    otherSocial: optionalText(PROFILE_LIMITS.url),
    /** Google review link the owner shares after a visit (checklist on Início). */
    reviewLink: httpUrl,
    paymentMethods: z.array(z.enum(PaymentMethod)).default([]),
    /** Free text next to the minutes rule (`tenants.cancel_notice_minutes`). */
    cancellationPolicy: optionalText(PROFILE_LIMITS.text),
    /** H-292: how late a visit may still be moved; absent: the same notice as a cancellation. */
    rescheduleNoticeMinutes: z.int().min(0).max(PROFILE_LIMITS.noticeMinutes).optional(),
    lateMove: z.enum(LateMove).optional(),
    /** H-312: a favour, money, an invitation; then sellers and other companies. */
    personalMatters: z.enum(OutsideAnswer).optional(),
    salesOffers: z.enum(OutsideAnswer).optional(),
    /** H-312: what to say to both, in the owner's words. */
    outsideText: optionalText(PROFILE_LIMITS.outside),
    /** The welcome message the owner uses today; Meta does not import it (spec 09). */
    welcomeMessage: optionalText(PROFILE_LIMITS.welcome),
    packages: z.array(packageSchema).max(PROFILE_LIMITS.packages).default([]),
    /** H-70: presencial, online and/or a domicílio, and where the home visits go. */
    serviceFormats: z.array(z.enum(ServiceFormat)).default([]),
    homeArea: optionalText(PROFILE_LIMITS.short),
    /** H-70: health plans accepted (free text), private-only and reimbursement receipt flags. */
    insurances: optionalText(PROFILE_LIMITS.text),
    privateOnly: z.boolean().optional(),
    reimbursementReceipt: z.boolean().optional(),
    /** H-70: who the work serves and who it does not (free text). */
    audience: optionalText(PROFILE_LIMITS.text),
    /** H-70: what to bring or wear and the exams to have at hand (free text). */
    preparation: optionalText(PROFILE_LIMITS.text),
  })
  .strict();
export type BusinessProfile = z.infer<typeof businessProfileSchema>;

const EMPTY: BusinessProfile = { areas: [], paymentMethods: [], packages: [], serviceFormats: [] };

/** The stored column as a profile; a broken value reads as empty so the assistant keeps working. */
export function parseBusinessProfile(raw: unknown): BusinessProfile {
  const parsed = businessProfileSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : { ...EMPTY };
}
