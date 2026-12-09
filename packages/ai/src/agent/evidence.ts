// FID-04 (H-143): the per-turn evidence ledger. In memory only; never persisted nor logged.

export const EvidenceKind = {
  price: 'price',
  time: 'time',
  /** "DD/MM HH:MM". */
  slot: 'slot',
  /** HH:MM of a live appointment of this contact. */
  appointment: 'appointment',
  /** booked, cancelled or rescheduled: a write tool re-read the row (receipt, H-124). */
  action: 'action',
  /** A payment status a tool read from the database (none today, H-154). */
  payment: 'payment',
  link: 'link',
  discount: 'discount',
  name: 'name',
  /** What the patient wrote, as a whole; it backs no clinic fact. */
  patientSaid: 'patient_said',
  preference: 'preference',
  policy: 'policy',
  clinical: 'clinical',
} as const;
export type EvidenceKind = (typeof EvidenceKind)[keyof typeof EvidenceKind];

export const EvidenceSource = {
  /** Published services, packages and the owner's knowledge base. */
  catalog: 'catalog',
  /** Opening hours, arrival and cancellation texts of the profile. */
  profile: 'profile',
  /** Agenda state read from the tables this turn (appointments, done, offers). */
  state: 'state',
  /** Earlier assistant replies: each passed this same check. */
  history: 'history',
  /** Tool results of this turn. */
  tool: 'tool',
  patient: 'patient',
  /** H-127: contact_facts or the professional's record. */
  contactFacts: 'contact_facts',
  config: 'config',
} as const;
export type EvidenceSource = (typeof EvidenceSource)[keyof typeof EvidenceSource];

const { catalog, profile, state, history, tool, patient, contactFacts, config } = EvidenceSource;

/** H-143: who may back each kind of fact. The patient backs only what the patient said. */
export const AUTHORITY: Readonly<Record<EvidenceKind, readonly EvidenceSource[]>> = {
  price: [catalog, tool],
  time: [profile, state, history, tool],
  slot: [state, history, tool],
  appointment: [state],
  action: [tool],
  payment: [tool],
  link: [tool],
  discount: [tool],
  name: [profile, state, tool],
  patient_said: [patient],
  preference: [contactFacts],
  policy: [config],
  clinical: [],
};

/** Empty: clinic-wide (catalog, profile). */
export interface EvidenceScope {
  conversationId?: string | undefined;
  appointmentId?: string | undefined;
}

export interface Evidence {
  id: string;
  kind: EvidenceKind;
  source: EvidenceSource;
  scope: EvidenceScope;
  value: string;
  observedAt: Date;
  validUntil?: Date | undefined;
}

export interface LedgerContext {
  conversationId?: string | undefined;
  /** The contact's live appointments; evidence of any other one is out of scope. */
  appointmentIds?: readonly string[] | undefined;
  now: Date;
}

function inScope({ conversationId, appointmentId }: EvidenceScope, ctx: LedgerContext): boolean {
  if (conversationId !== undefined && conversationId !== ctx.conversationId) return false;
  return appointmentId === undefined || (ctx.appointmentIds ?? []).includes(appointmentId);
}

/** Authoritative source, right scope, still valid. */
export const usable = (evidence: Evidence, ctx: LedgerContext): boolean =>
  AUTHORITY[evidence.kind].includes(evidence.source) &&
  inScope(evidence.scope, ctx) &&
  (evidence.validUntil === undefined || evidence.validUntil > ctx.now);

/** The turn's ledger and the context its evidence is judged in. */
export interface Ledger {
  ledger: readonly Evidence[];
  ctx: LedgerContext;
}

export const usableValues = (
  { ledger, ctx }: Ledger,
  kind: EvidenceKind,
  sources: readonly EvidenceSource[] = AUTHORITY[kind],
): string[] =>
  ledger
    .filter((one) => one.kind === kind && sources.includes(one.source) && usable(one, ctx))
    .map(({ value }) => value);

/** What the patient said: in scope, never authoritative for anything but itself. */
export const patientValues = ({ ledger, ctx }: Ledger, kind: EvidenceKind): string[] =>
  ledger
    .filter((one) => one.kind === kind && one.source === patient && inScope(one.scope, ctx))
    .map(({ value }) => value);
