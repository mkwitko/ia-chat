import * as z from 'zod';
import { DayPeriod } from '../agenda/spread.ts';

// H-80: short structured facts per service and the client's preferences. Both go to the
// assistant as data (packages/ai `serviceDetailLines`, `preferenceLines`), never as instructions.

export const SERVICE_DETAIL_MAX_CHARS = 300;
export const CALL_NAME_MAX_CHARS = 40;
const WEEKDAY_MAX = 6;

/** Field names, same as the Prisma `Service` columns. */
export const ServiceDetailKey = {
  whatToBring: 'whatToBring',
  preparation: 'preparation',
  attire: 'attire',
  cancellationPolicy: 'cancellationPolicy',
} as const;
export type ServiceDetailKey = (typeof ServiceDetailKey)[keyof typeof ServiceDetailKey];
export const SERVICE_DETAIL_KEYS = Object.values(ServiceDetailKey);

/** Empty text clears the field (null); absent leaves it as it is. */
const detailText = z
  .string()
  .trim()
  .max(SERVICE_DETAIL_MAX_CHARS)
  .transform((text) => (text.length > 0 ? text : null))
  .nullable()
  .optional();

export const serviceDetailsSchema = z.object({
  whatToBring: detailText,
  preparation: detailText,
  attire: detailText,
  cancellationPolicy: detailText,
});
export type ServiceDetails = Partial<Record<ServiceDetailKey, string | null>>;

/** Only the fields the request sent, so an absent one is left as it is in the database. */
export function definedDetails(
  input: Partial<Record<ServiceDetailKey, string | null | undefined>>,
): ServiceDetails {
  return Object.fromEntries(
    SERVICE_DETAIL_KEYS.flatMap((key) => (input[key] === undefined ? [] : [[key, input[key]]])),
  );
}

export const clientPreferencesSchema = z
  .object({
    callName: z
      .string()
      .trim()
      .max(CALL_NAME_MAX_CHARS)
      .transform((text) => (text.length > 0 ? text : null))
      .nullable(),
    preferredPeriod: z.enum(Object.values(DayPeriod)).nullable(),
    preferredWeekdays: z
      .array(z.int().min(0).max(WEEKDAY_MAX))
      .max(WEEKDAY_MAX + 1)
      .transform((days) => [...new Set(days)].toSorted((a, b) => a - b)),
    /** H-281: already a client before the system; absent = unchanged. */
    returningClient: z.boolean().optional(),
  })
  .strict();
export type ClientPreferences = z.infer<typeof clientPreferencesSchema>;
