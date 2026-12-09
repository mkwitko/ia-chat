import { PlanId } from './plans.ts';

// Recursos (owner decision, 26/11/2026; spec 01 "Recursos", H-51): features the owner turns on
// and off. A feature outside the tenant's plan is never on. Inside it, it is on unless the owner
// turned it off (or it is off by default). The panel, the API and the worker read this
// catalog; nothing else decides.

export const Feature = {
  audioTranscription: 'audio_transcription',
  pixDeposit: 'pix_deposit',
  ocrPixReceipt: 'ocr_pix_receipt',
  ocrIdCard: 'ocr_id_card',
  ocrMedicalRequest: 'ocr_medical_request',
  waitlist: 'waitlist',
  packageBalance: 'package_balance',
  recoveredReport: 'recovered_report',
  noShowFollowUp: 'no_show_follow_up',
  leadFollowUp: 'lead_follow_up',
  reviewRequest: 'review_request',
  reactivation: 'reactivation',
  crm: 'crm',
  qualityReport: 'quality_report',
  returnAlert: 'return_alert',
  noShowRiskReminder: 'no_show_risk_reminder',
  reminderButtons: 'reminder_buttons',
  /** Research 09 #15 (H-110): ask the new patient for name, birth date and how they found us. */
  patientPreregistration: 'patient_preregistration',
  sessionPixCharge: 'session_pix_charge',
  dailySummary: 'daily_summary',
  /** H-112: discounts the owner registers; the assistant offers only those. */
  serviceDiscounts: 'service_discounts',
  /** JOR-07 (H-134): one question after the visit; unhappy goes only to the professional. */
  satisfactionSurvey: 'satisfaction_survey',
} as const;
export type Feature = (typeof Feature)[keyof typeof Feature];

/** The lowest plan that includes each feature; the plans above include it too. */
export const FEATURE_PLAN = {
  [Feature.audioTranscription]: PlanId.essencial,
  [Feature.pixDeposit]: PlanId.agenda,
  [Feature.ocrPixReceipt]: PlanId.agenda,
  [Feature.ocrIdCard]: PlanId.pro,
  [Feature.ocrMedicalRequest]: PlanId.pro,
  [Feature.waitlist]: PlanId.agenda,
  [Feature.packageBalance]: PlanId.agenda,
  [Feature.recoveredReport]: PlanId.pro,
  [Feature.noShowFollowUp]: PlanId.pro,
  [Feature.leadFollowUp]: PlanId.pro,
  [Feature.reviewRequest]: PlanId.pro,
  [Feature.reactivation]: PlanId.pro,
  [Feature.crm]: PlanId.pro,
  [Feature.qualityReport]: PlanId.pro,
  [Feature.returnAlert]: PlanId.pro,
  [Feature.noShowRiskReminder]: PlanId.agenda,
  [Feature.reminderButtons]: PlanId.agenda,
  [Feature.patientPreregistration]: PlanId.agenda,
  [Feature.sessionPixCharge]: PlanId.agenda,
  [Feature.dailySummary]: PlanId.essencial,
  [Feature.serviceDiscounts]: PlanId.agenda,
  [Feature.satisfactionSurvey]: PlanId.pro,
} as const satisfies Record<Feature, PlanId>;

/**
 * Off until the owner turns it on, even inside the plan: the exam summary is health data (owner
 * decision, 26/11/2026; spec 06); the messages the assistant starts on its own were the owner's
 * switches, off by default, before they moved here (H-56).
 */
const OFF_BY_DEFAULT: ReadonlySet<Feature> = new Set([
  Feature.ocrMedicalRequest,
  Feature.noShowFollowUp,
  Feature.leadFollowUp,
  Feature.reviewRequest,
  // H-104 to H-106: new messages to the client, off until the owner chooses them.
  Feature.returnAlert,
  Feature.noShowRiskReminder,
  Feature.reminderButtons,
  Feature.patientPreregistration,
  Feature.dailySummary,
  // H-112: the assistant offers a price cut only after the owner registers and turns it on.
  Feature.serviceDiscounts,
  // H-134: a new message to the client after the visit, off until the owner chooses it.
  Feature.satisfactionSurvey,
]);

export const FEATURES: readonly Feature[] = Object.values(Feature);

const PLAN_ORDER: readonly PlanId[] = [PlanId.essencial, PlanId.agenda, PlanId.pro, PlanId.clinica];

export function isFeature(value: string): value is Feature {
  return FEATURES.some((feature) => feature === value);
}

export function planIncludes(plan: PlanId, feature: Feature): boolean {
  return PLAN_ORDER.indexOf(plan) >= PLAN_ORDER.indexOf(FEATURE_PLAN[feature]);
}

export interface FeatureState {
  feature: Feature;
  /** The lowest plan that has it, shown when the tenant's plan does not. */
  plan: PlanId;
  included: boolean;
  enabled: boolean;
}

/** The owner's saved choices; a feature without one follows the plan. */
export type FeatureChoices = Partial<Record<Feature, boolean>>;

export function featureStates(plan: PlanId, choices: FeatureChoices): FeatureState[] {
  return FEATURES.map((feature) => {
    const included = planIncludes(plan, feature);
    return {
      feature,
      plan: FEATURE_PLAN[feature],
      included,
      enabled: included && (choices[feature] ?? !OFF_BY_DEFAULT.has(feature)),
    };
  });
}

/** The features that run for this plan and these choices. */
export function enabledFeatures(plan: PlanId, choices: FeatureChoices): ReadonlySet<Feature> {
  return new Set(
    featureStates(plan, choices).flatMap((state) => (state.enabled ? [state.feature] : [])),
  );
}
