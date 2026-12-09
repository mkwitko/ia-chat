import type { Tx } from '../index.ts';
import { InsightQuery, type InsightInput } from './catalog.ts';
import { runInsight } from './run.ts';

// H-170: the business in one short digest, for Início and the Monday report. Counts only, all from
// the insight catalog and the contacts table; no names, no message text, no percentages.

const BOOKED = 'booked';

/** What the digest suggests doing next; the screens decide the words and the link. */
export const DigestAction = {
  priceNoBooking: 'price_no_booking',
  emptySlots: 'empty_slots',
} as const;
export type DigestAction = (typeof DigestAction)[keyof typeof DigestAction];

export interface DigestCounts {
  /** Contacts created in the period. */
  newContacts: number;
  /** Contacts who wrote in the period and booked in it. */
  booked: number;
  /** Asked the price in the period and have not booked since. */
  interested: number;
  /** Free slots in the next 7 days. */
  emptySlots: number;
}

export interface WeeklyDigest extends DigestCounts {
  /** At most two, in the order worth doing them. */
  actions: DigestAction[];
}

/** The follow-up of those who asked the price, then the slots to fill; none when both are zero. */
export function digestActions({ interested, emptySlots }: DigestCounts): DigestAction[] {
  return [
    ...(interested > 0 ? [DigestAction.priceNoBooking] : []),
    ...(emptySlots > 0 ? [DigestAction.emptySlots] : []),
  ];
}

export async function readDigest(
  tx: Tx,
  { range, now, timezone }: Omit<InsightInput, 'withNames'>,
): Promise<WeeklyDigest> {
  const input = { range, now, timezone, withNames: false };
  const [newContacts, conversion, price, slots] = await Promise.all([
    tx.contact.count({ where: { createdAt: { gte: range.start, lt: range.end } } }),
    runInsight(tx, InsightQuery.conversionByStage, input),
    runInsight(tx, InsightQuery.priceNoBooking, input),
    runInsight(tx, InsightQuery.emptySlotsNextWeek, input),
  ]);
  const counts = {
    newContacts,
    booked: conversion.rows.find((one) => one.key === BOOKED)?.count ?? 0,
    interested: price.total,
    emptySlots: slots.total,
  };
  return { ...counts, actions: digestActions(counts) };
}
