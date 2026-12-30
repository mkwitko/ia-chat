// Spec 04, "Validação da saída": what the deterministic checks can refuse, in the order they are
// reported (validate.ts sorts by it).

export const Violation = {
  empty: 'empty',
  tooLong: 'too_long',
  systemMarkup: 'system_markup',
  forbiddenPrice: 'forbidden_price',
  unknownPrice: 'unknown_price',
  unknownTime: 'unknown_time',
  /** H-95: a day with a time ("sábado, 9/1, às 8h") that no tool, state or earlier reply holds. */
  unknownSlot: 'unknown_slot',
  unconfirmedAction: 'unconfirmed_action',
  /** H-154: said a payment was received; the assistant never knows that. */
  unconfirmedPayment: 'unconfirmed_payment',
  forbiddenTerm: 'forbidden_term',
  clinicalConduct: 'clinical_conduct',
  /** H-83: a booking link that did not come from enviar_link_agendamento. */
  unknownLink: 'unknown_link',
  /** H-210 (E): an Asaas payment link that did not come from enviar_link_pagamento. */
  unbackedPaymentLink: 'unbacked_payment_link',
  /** H-99: the prompt's wording (perfil, ferramenta, sistema...) said to the patient. */
  internalTerm: 'internal_term',
  /** H-118: in the professional's own voice, spoke of him in the third person. */
  thirdPerson: 'third_person',
  /** H-118: implied that someone else has an appointment ("o horário agendado da Carla"). */
  thirdParty: 'third_party',
  /** H-118: availability, or an offer to consult, that no tool of the turn backs. */
  unbackedClaim: 'unbacked_claim',
  /** H-123: "anotei", "registramos" that no recording tool backs (advisory). */
  unbackedRecord: 'unbacked_record',
  /** H-119: offered to send the booking link instead of sending it. */
  unsentLink: 'unsent_link',
  /** H-163: quoted a price for "a primeira" while the last reply listed several items. */
  ambiguousReference: 'ambiguous_reference',
  /** H-179: an amount in the reply, and the person never asked about price or payment. */
  unaskedPrice: 'unasked_price',
  /** H-201: said the conversation goes (or went) to the professional; no handoff tool ran. */
  unbackedHandoff: 'unbacked_handoff',
  /** H-178: said the cancel deadline passed (or holds) against what the listing computed. */
  wrongDeadline: 'wrong_deadline',
  /** H-233: "não há atendimento hoje": the professional books outside the hours too. */
  deniedDay: 'denied_day',
  /** H-256: a Pix key, phone, document, e-mail or site that nothing in the turn holds. */
  unknownContact: 'unknown_contact',
  /** H-296: a question or request of the person's got no answer; asks for one retry, never blocks. */
  leftOut: 'left_out',
  /** H-256 (advisory): "quinta às 15h" when that time was offered only on another weekday. */
  wrongWeekday: 'wrong_weekday',
} as const;
export type Violation = (typeof Violation)[keyof typeof Violation];

/**
 * H-123: low-precision checks. Logged by name, never retried nor blocked: a false block costs a
 * retry and, twice, a handoff. Every other violation blocks.
 */
export const ADVISORY: ReadonlySet<Violation> = new Set([
  Violation.thirdPerson,
  Violation.unbackedRecord,
  Violation.unsentLink,
  Violation.wrongWeekday,
]);
