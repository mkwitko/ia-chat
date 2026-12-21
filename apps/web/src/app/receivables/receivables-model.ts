import { documentDigits } from '@/lib/document-mask';
import { parseReais } from '@/lib/money';
import { phoneDigits } from '@/lib/phone';
import { cepDigits, CEP_LENGTH } from '@/lib/cep';
import { TopicStatus, type TopicSummary } from '../clinic/clinic-model';
import { AccountStatus, type AccountInput, type PaymentsView } from './receivables-api';
import { ReceivablesCopy as Copy } from './receivables-copy';

const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;
const DEFAULT_DUE_DAYS = 3;
const DAY_MS = 86_400_000;
const DATE_LENGTH = 'yyyy-mm-dd'.length;
const PHONE_MIN = 10;
const EMPTY = '';

/** Today plus three days, as `yyyy-mm-dd` (the default due date of a charge). */
export const defaultDueDate = (now = new Date()): string =>
  new Date(now.getTime() + DEFAULT_DUE_DAYS * DAY_MS).toISOString().slice(0, DATE_LENGTH);

export interface AccountDraft {
  name: string;
  email: string;
  document: string;
  birthDate: string;
  companyType: string;
  /** Masked reais, as typed. */
  income: string;
  phone: string;
  cep: string;
  street: string;
  number: string;
  province: string;
}

/** The API body, or null while something Asaas requires is missing. */
export function accountInput(draft: AccountDraft): AccountInput | null {
  const document = documentDigits(draft.document);
  const person = document.length === CPF_LENGTH;
  const company = document.length === CNPJ_LENGTH;
  const typeOk = person ? draft.birthDate !== EMPTY : company && draft.companyType !== EMPTY;
  const phone = phoneDigits(draft.phone);
  const income = parseReais(draft.income);
  const filled = [draft.name, draft.email, draft.street, draft.number, draft.province].every(
    (value) => value.trim() !== EMPTY,
  );
  if (!typeOk || !filled || !income) return null;
  if (phone.length < PHONE_MIN || cepDigits(draft.cep).length !== CEP_LENGTH) return null;
  return {
    name: draft.name.trim(),
    email: draft.email.trim(),
    document,
    ...(person ? { birthDate: draft.birthDate } : { companyType: draft.companyType }),
    incomeCents: income,
    mobilePhone: phone,
    address: draft.street.trim(),
    addressNumber: draft.number.trim(),
    province: draft.province.trim(),
    postalCode: cepDigits(draft.cep),
  };
}

/** "2027-02-10" as "10/02/2027". */
export function dayLabel(date: string): string {
  const [year = '', month = '', day = ''] = date.split('-');
  return `${day}/${month}/${year}`;
}

/** Search params that open the charge screen for one client (and appointment or service). */
export const ChargeParam = {
  contact: 'contato',
  appointment: 'atendimento',
  service: 'servico',
} as const;

export function chargePath(
  base: string,
  params: Partial<Record<keyof typeof ChargeParam, string>>,
) {
  const query = new URLSearchParams();
  for (const [key, name] of Object.entries(ChargeParam)) {
    const value = params[key as keyof typeof ChargeParam];
    if (value) query.set(name, value);
  }
  return `${base}?${query.toString()}`;
}

/** The row of Meu consultório: optional, so it never blocks the "ready" state of the guide. */
export function receivablesSummary(view: PaymentsView): TopicSummary {
  if (!view.enabled || !view.status)
    return { value: Copy.summaryOff, status: TopicStatus.optional };
  const done = view.status === AccountStatus.approved;
  return {
    value: Copy.summaryStatus[view.status],
    status: done ? TopicStatus.done : TopicStatus.optional,
  };
}
