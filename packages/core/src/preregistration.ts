// Research 09 #15 (H-110): administrative pre-registration the assistant may ask once after a
// booking. Never clinical; the fields are optional and the patient can skip all of them.

export const PreregField = {
  fullName: 'full_name',
  birthDate: 'birth_date',
  heardFrom: 'heard_from',
} as const;
export type PreregField = (typeof PreregField)[keyof typeof PreregField];

/** "Como conheceu o consultório": a closed list, so the answer can be counted. */
export const HeardFrom = {
  referral: 'referral',
  instagram: 'instagram',
  google: 'google',
  passingBy: 'passing_by',
  other: 'other',
} as const;
export type HeardFrom = (typeof HeardFrom)[keyof typeof HeardFrom];

export const PREREG_FIELDS: readonly PreregField[] = Object.values(PreregField);
export const HEARD_FROM_OPTIONS: readonly HeardFrom[] = Object.values(HeardFrom);

const MIN_BIRTH_YEAR = 1900;
const MIN_FULL_NAME_WORDS = 2;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in the past, after 1900; anything else is dropped. */
export function cleanBirthDate(iso: string, now: Date): string | null {
  if (!ISO_DATE.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  const real = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return real && date.getUTCFullYear() >= MIN_BIRTH_YEAR && date < now ? iso : null;
}

export interface PreregContact {
  name: string | null;
  birthDate: Date | null;
  heardFrom: string | null;
}

const hasFullName = (name: string | null): boolean =>
  (name?.trim().split(/\s+/).length ?? 0) >= MIN_FULL_NAME_WORDS;

/** The configured fields the contact record still lacks. */
export function missingFields(
  configured: readonly PreregField[],
  contact: PreregContact,
): PreregField[] {
  const filled: Record<PreregField, boolean> = {
    [PreregField.fullName]: hasFullName(contact.name),
    [PreregField.birthDate]: contact.birthDate !== null,
    [PreregField.heardFrom]: contact.heardFrom !== null,
  };
  return configured.filter((field) => !filled[field]);
}
