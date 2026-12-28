import * as z from 'zod';

// H-287: the changes in the agenda, part of the union in change.ts. The person, the appointment
// and the free time are found by the code (visit-changes.ts), never written by the model.

export const VisitOutcome = { attended: 'attended', noShow: 'no_show' } as const;
export type VisitOutcome = (typeof VisitOutcome)[keyof typeof VisitOutcome];

const MAX_NAME = 120;
const MAX_PHONE = 20;
const appointmentId = z.uuid();
const startsAt = z.iso.datetime({ offset: true });
/** Made with the proposal: "Aplicar" twice books once. */
const key = z.uuid();
/** `contactId` of who has a file; name and phone of who does not yet. */
const patient = z.union([
  z.object({ contactId: z.uuid() }).strict(),
  z
    .object({
      name: z.string().trim().min(1).max(MAX_NAME),
      phone: z.string().trim().min(1).max(MAX_PHONE),
    })
    .strict(),
]);
export type VisitPatient = z.infer<typeof patient>;

export const VISIT_CHANGES = [
  z.object({
    kind: z.literal('visit_book'),
    key,
    patient,
    serviceId: z.uuid(),
    professionalId: z.uuid(),
    startsAt,
  }),
  z.object({ kind: z.literal('visit_move'), key, appointmentId, startsAt }),
  z.object({ kind: z.literal('visit_cancel'), appointmentId }),
  z.object({ kind: z.literal('visit_mark'), appointmentId, outcome: z.enum(VisitOutcome) }),
  /** Takes someone off the waitlist. */
  z.object({ kind: z.literal('waitlist_leave'), entryId: z.uuid() }),
] as const;
export type VisitChange = z.infer<(typeof VISIT_CHANGES)[number]>;
export type VisitKind = VisitChange['kind'];

const VISIT_KINDS: ReadonlySet<string> = new Set(
  VISIT_CHANGES.map((schema) => schema.shape.kind.value),
);
export const isVisitChange = <T extends { kind: string }>(
  change: T,
): change is T & { kind: VisitKind } => VISIT_KINDS.has(change.kind);
