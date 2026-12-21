import * as z from 'zod';
import {
  accountSchema,
  chargeSchema,
  documentsSchema,
  idSchema,
  type NewAccount,
  type NewPatient,
  type NewPatientCharge,
} from './types.ts';
import { PATIENT_WEBHOOK_EVENTS } from './events.ts';

export interface PatientPaymentsConfig {
  /** Our parent-account key: only creates sub-accounts. */
  apiKey: string;
  baseUrl: string;
  /** Test seam. */
  fetch?: typeof fetch;
}

export class PatientPaymentsError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

interface ApiRequest {
  method: string;
  path: string;
  /** Sub-account key; the parent key when absent. */
  key?: string;
  body?: object;
}

const CENTS = 100;
const USER_AGENT = 'consultorio-aberto';
const BILLING_TYPE = 'UNDEFINED';
const WEBHOOK_NAME = 'Consultório Aberto';
const SEND_TYPE = 'SEQUENTIALLY';
const API_VERSION = 3;
const Method = { get: 'GET', post: 'POST', delete: 'DELETE' } as const;

/** Sub-account calls of H-210: the professional's own Asaas account, no split. */
export class PatientPaymentsClient {
  private readonly config: PatientPaymentsConfig;
  constructor(config: PatientPaymentsConfig) {
    this.config = config;
  }

  private async call<T>(request: ApiRequest, schema: z.ZodType<T>): Promise<T> {
    const { method, path, body, key } = request;
    const send = this.config.fetch ?? fetch;
    const response = await send(`${this.config.baseUrl}${path}`, {
      method,
      headers: {
        access_token: key ?? this.config.apiKey,
        'content-type': 'application/json',
        'user-agent': USER_AGENT,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new PatientPaymentsError(`asaas ${method} ${path}`, response.status);
    return schema.parse(await response.json());
  }

  createAccount(input: NewAccount) {
    const { webhookUrl, webhookToken, incomeCents, ...rest } = input;
    const webhook = {
      name: WEBHOOK_NAME,
      url: webhookUrl,
      email: input.email,
      sendType: SEND_TYPE,
      interrupted: false,
      enabled: true,
      apiVersion: API_VERSION,
      authToken: webhookToken,
      events: PATIENT_WEBHOOK_EVENTS,
    };
    const body = { ...rest, incomeValue: incomeCents / CENTS, webhooks: [webhook] };
    return this.call({ method: Method.post, path: '/accounts', body }, accountSchema);
  }

  /** The link where the professional sends the documents, or null while Asaas has none. */
  async onboardingUrl(key: string): Promise<string | null> {
    const request = { method: Method.get, path: '/myAccount/documents', key };
    const documents = await this.call(request, documentsSchema);
    return documents.find((doc) => doc.onboardingUrl)?.onboardingUrl ?? null;
  }

  async createCustomer(key: string, input: NewPatient): Promise<string> {
    const body = {
      name: input.name,
      cpfCnpj: input.cpfCnpj,
      mobilePhone: input.mobilePhone,
      externalReference: input.reference,
      notificationDisabled: true,
    };
    return (await this.call({ method: Method.post, path: '/customers', key, body }, idSchema)).id;
  }

  createCharge(key: string, input: NewPatientCharge) {
    const body = {
      customer: input.customerId,
      billingType: BILLING_TYPE,
      value: input.cents / CENTS,
      dueDate: input.dueDate,
      description: input.description,
      externalReference: input.reference,
    };
    return this.call({ method: Method.post, path: '/payments', key, body }, chargeSchema);
  }

  async cancelCharge(key: string, paymentId: string): Promise<void> {
    await this.call({ method: Method.delete, path: `/payments/${paymentId}`, key }, z.unknown());
  }
}
