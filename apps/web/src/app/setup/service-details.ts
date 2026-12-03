import type { ServiceInput } from './setup-api';

// Mirrors SERVICE_DETAIL_* in packages/core/src/profile/service-details.ts (H-80); the API enforces it.

export const SERVICE_DETAIL_MAX_CHARS = 300;
export const DETAIL_KEYS = ['whatToBring', 'preparation', 'attire', 'cancellationPolicy'] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type Details = Record<DetailKey, string>;

export const detailsOf = (service: Partial<ServiceInput> | undefined): Details => ({
  whatToBring: service?.whatToBring ?? '',
  preparation: service?.preparation ?? '',
  attire: service?.attire ?? '',
  cancellationPolicy: service?.cancellationPolicy ?? '',
});

/** How many of the four fields have text: the chip on the service card. */
export const filledCount = (service: Partial<ServiceInput>): number =>
  DETAIL_KEYS.filter((key) => Boolean(service[key]?.trim())).length;
