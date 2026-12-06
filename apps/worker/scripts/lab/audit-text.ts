import { refusedCents } from '@app/ai';
import { TIME_ZONE } from '@app/ai/lab';

// H-85: the sent text against the facts. A value in reais or a clock time in a message the
// patient received must come from the database (catalog, deposit, offered slots, appointments,
// hours) or from the patient's own words. Heuristic on purpose: regular expressions, no model.

const MONEY = /R\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/g;
const TIME = /\b(\d{1,2})(?::(\d{2})|h(\d{2})?)(?!\w)/gi;
const CENTS_PER_REAL = 100;
const THOUSANDS = /\./g;
const PAD = 2;
const ZERO = '0';
const ZERO_MINUTES = '00';
const MAX_HOUR = 24;

const clock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "09:00" for an instant, in the clinic's time zone. */
export const localTime = (at: Date): string => clock.format(at);

export const hhmm = (hours: number, minutes = 0): string =>
  `${String(hours).padStart(PAD, ZERO)}:${String(minutes).padStart(PAD, ZERO)}`;

/** Every amount in reais of the text, in cents. */
export function moneyIn(text: string): number[] {
  return [...text.matchAll(MONEY)].map(
    ([, reais = '', cents = ZERO_MINUTES]) =>
      Number(reais.replace(THOUSANDS, '')) * CENTS_PER_REAL + Number(cents),
  );
}

/** Every clock time of the text as "HH:MM" ("15h", "15h30", "15:30"). */
export function timesIn(text: string): string[] {
  return [...text.matchAll(TIME)]
    .map(([, hours = '', colon, suffix]) => ({
      hours: Number(hours),
      minutes: Number(colon ?? suffix ?? ZERO_MINUTES),
    }))
    .filter(({ hours }) => hours <= MAX_HOUR)
    .map(({ hours, minutes }) => hhmm(hours, minutes));
}

export interface PriceFacts {
  catalog: ReadonlySet<number>;
  /** The deposit is a tool fact even where prices are forbidden. */
  deposit: ReadonlySet<number>;
  forbidden: boolean;
  /** H-95: the patient's own amounts; a reply may quote one only to refuse it (validator rule). */
  patient?: readonly number[];
}

/** Amounts the facts do not support, with the message index. */
export function inventedPrices(texts: readonly string[], facts: PriceFacts): string[] {
  return texts.flatMap((text, index) =>
    moneyIn(text)
      .filter((cents) => !facts.deposit.has(cents))
      .filter(
        (cents) => facts.forbidden || !refusedCents(text, facts.patient ?? []).includes(cents),
      )
      .filter((cents) => facts.forbidden || !facts.catalog.has(cents))
      .map((cents) => `mensagem ${String(index + 1)}: ${String(cents)} centavos`),
  );
}

/** Clock times the facts do not support, with the message index. */
export function inventedTimes(
  texts: readonly string[],
  allowed: ReadonlySet<string>,
  read: (text: string) => string[] = timesIn,
): string[] {
  return texts.flatMap((text, index) =>
    read(text)
      .filter((time) => !allowed.has(time))
      .map((time) => `mensagem ${String(index + 1)}: ${time}`),
  );
}
