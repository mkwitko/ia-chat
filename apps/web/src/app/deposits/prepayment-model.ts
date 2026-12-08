import { centsToInput, parseReais } from '@/lib/money';
import {
  AmountKind,
  DepositMethod,
  PrepaymentMode,
  type DepositService,
  type DepositSettingsInput,
  type DepositSettingsView,
} from './deposits-api';

// H-85: the settings screen's form state and the PUT body it becomes. Money is typed masked
// (R$) and sent in cents; a percent is typed as whole digits from 1 to 100.

export const HALF_HOUR = 30;
const MAX_PERCENT = 100;
const MAX_PERCENT_DIGITS = 3;
const NOTHING = '';

export type Amounts = Record<string, string>;

export interface PrepaymentForm {
  mode: PrepaymentMode;
  amountKind: AmountKind;
  /** Masked reais or percent digits, by `amountKind`. */
  amount: string;
  /** Per service, in the same unit as `amount`; blank = the default. */
  overrides: Amounts;
  required: boolean;
  methods: DepositMethod[];
  pixKey: string;
  receiverName: string;
  city: string;
  holdMinutes: number;
  refundPolicy: string;
}

export type SetForm = (change: Partial<PrepaymentForm>) => void;

export type FormError = 'invalidAmount' | 'invalidPercent';

/** Digits only, never above 100: what a percent field shows while typing. */
export const maskPercent = (typed: string): string => {
  const digits = typed.replaceAll(/\D/g, NOTHING).slice(0, MAX_PERCENT_DIGITS);
  if (!digits) return NOTHING;
  return String(Math.min(Number(digits), MAX_PERCENT));
};

const overrideOf = (service: DepositService, kind: AmountKind): string => {
  if (kind === AmountKind.percent)
    return service.depositPercent ? String(service.depositPercent) : NOTHING;
  return service.depositCents ? centsToInput(service.depositCents) : NOTHING;
};

export function initialForm(view: DepositSettingsView): PrepaymentForm {
  const saved = view.settings;
  const amountKind = saved?.amountKind ?? AmountKind.fixed;
  const fixed = saved?.fixedCents ? centsToInput(saved.fixedCents) : NOTHING;
  return {
    mode: saved?.mode ?? PrepaymentMode.deposit,
    amountKind,
    amount: amountKind === AmountKind.percent ? String(saved?.percent ?? NOTHING) : fixed,
    overrides: Object.fromEntries(
      view.services.map((one) => [one.id, overrideOf(one, amountKind)]),
    ),
    required: saved?.required ?? true,
    methods: saved?.methods ?? [DepositMethod.pix],
    pixKey: saved?.pixKey ?? NOTHING,
    receiverName: saved?.receiverName ?? NOTHING,
    city: saved?.city ?? NOTHING,
    holdMinutes: saved?.holdMinutes ?? HALF_HOUR,
    refundPolicy: saved?.refundPolicy ?? NOTHING,
  };
}

/** Switching fixed/percent clears the amounts typed in the other unit. */
export const withKind = (form: PrepaymentForm, amountKind: AmountKind): PrepaymentForm => ({
  ...form,
  amountKind,
  amount: NOTHING,
  overrides: Object.fromEntries(Object.keys(form.overrides).map((id) => [id, NOTHING])),
});

/** Cents or percent from a typed value; undefined = blank, null = not a value. */
function valueOf(text: string, kind: AmountKind): number | null | undefined {
  if (!text.trim()) return undefined;
  if (kind === AmountKind.fixed) return parseReais(text) || null;
  const percent = Number(text);
  return Number.isInteger(percent) && percent >= 1 && percent <= MAX_PERCENT ? percent : null;
}

export function toBody(form: PrepaymentForm): DepositSettingsInput | FormError {
  const { amountKind: kind, amount, overrides, ...rest } = form;
  const error = kind === AmountKind.fixed ? 'invalidAmount' : 'invalidPercent';
  const typed = [amount, ...Object.values(overrides)];
  if (typed.some((text) => valueOf(text, kind) === null)) return error;
  const value = (text: string) => valueOf(text, kind) ?? null;
  const fixed = kind === AmountKind.fixed;
  return {
    ...rest,
    amountKind: kind,
    fixedCents: fixed ? value(amount) : null,
    percent: fixed ? null : value(amount),
    refundPolicy: form.refundPolicy.trim() || null,
    services: Object.entries(overrides).map(([id, text]) => ({
      id,
      depositCents: fixed ? value(text) : null,
      depositPercent: fixed ? null : value(text),
    })),
  };
}
