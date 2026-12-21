import * as z from 'zod';

// H-210: only the fields we read; Asaas adds attributes over time.

export const PaymentAccountState = {
  awaitingDocuments: 'awaiting_documents',
  inReview: 'in_review',
  approved: 'approved',
  rejected: 'rejected',
} as const;
export type PaymentAccountState = (typeof PaymentAccountState)[keyof typeof PaymentAccountState];

export const ChargeState = {
  pending: 'pending',
  paid: 'paid',
  overdue: 'overdue',
  cancelled: 'cancelled',
} as const;
export type ChargeState = (typeof ChargeState)[keyof typeof ChargeState];

export const CompanyType = { mei: 'MEI', limited: 'LIMITED', individual: 'INDIVIDUAL' } as const;
export type CompanyType = (typeof CompanyType)[keyof typeof CompanyType];

export const accountSchema = z.object({
  id: z.string(),
  apiKey: z.string(),
  walletId: z.string(),
});
export type CreatedAccount = z.infer<typeof accountSchema>;

const documentSchema = z.object({ onboardingUrl: z.string().nullish() });
/** Asaas answers `{ data: [...] }`; a bare array is accepted too. */
export const documentsSchema = z
  .union([z.object({ data: z.array(documentSchema) }), z.array(documentSchema)])
  .transform((raw) => (Array.isArray(raw) ? raw : raw.data));

export const idSchema = z.object({ id: z.string() });

export const chargeSchema = z.object({
  id: z.string(),
  status: z.string(),
  invoiceUrl: z.string(),
});

/** Payment events carry `payment`; account events only the event name. */
export const patientEventSchema = z.object({
  id: z.string(),
  event: z.string(),
  payment: z.object({ id: z.string() }).optional(),
});
export type PatientEvent = z.infer<typeof patientEventSchema>;

export interface NewAccount {
  name: string;
  email: string;
  cpfCnpj: string;
  /** CPF accounts only (yyyy-mm-dd). */
  birthDate?: string | undefined;
  /** CNPJ accounts only. */
  companyType?: CompanyType | undefined;
  mobilePhone: string;
  incomeCents: number;
  address: string;
  addressNumber: string;
  province: string;
  postalCode: string;
  webhookUrl: string;
  /** At least 32 characters; Asaas sends it back in `asaas-access-token`. */
  webhookToken: string;
}

export interface NewPatient {
  name: string;
  cpfCnpj: string;
  mobilePhone?: string;
  /** Our contact id, for reconciliation on the Asaas side. */
  reference: string;
}

export interface NewPatientCharge {
  customerId: string;
  cents: number;
  description: string;
  dueDate: string;
  reference: string;
}
