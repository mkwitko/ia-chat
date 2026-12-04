import { LOCAL_OFFSET_MS, TIME_ZONE, UTC_OFFSET } from './data/clinic.ts';

const HAS_OFFSET = /(?:[+-]\d{2}:\d{2}|Z)$/;

const SLOT_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** "terça-feira, 05/01, 15:00" in the clinic's time zone. */
export function formatSlot(date: Date): string {
  return SLOT_FORMAT.format(date);
}

const CENTS_PER_REAL = 100;
const MONEY_DECIMALS = 2;

export function formatCents(cents: number): string {
  return `R$ ${(cents / CENTS_PER_REAL).toFixed(MONEY_DECIMALS).replace('.', ',')}`;
}

export function parseStart(value: string): Date {
  return new Date(HAS_OFFSET.test(value) ? value : `${value}${UTC_OFFSET}`);
}

export function isoLocal(date: Date): string {
  const shifted = new Date(date.getTime() + LOCAL_OFFSET_MS);
  return `${shifted.toISOString().slice(0, 'AAAA-MM-DDTHH:MM'.length)}:00${UTC_OFFSET}`;
}
