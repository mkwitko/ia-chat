import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/features/feature-routes.ts (contract in spec 10, "Recursos").

export const FEATURES_PATH = '/api/features';
const PUT = 'PUT';

export const FeatureKey = {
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
  patientPreregistration: 'patient_preregistration',
  sessionPixCharge: 'session_pix_charge',
  dailySummary: 'daily_summary',
  serviceDiscounts: 'service_discounts',
  satisfactionSurvey: 'satisfaction_survey',
} as const;
export type FeatureKey = (typeof FeatureKey)[keyof typeof FeatureKey];

export interface FeatureState {
  feature: FeatureKey;
  /** The lowest plan that has it. */
  plan: string;
  included: boolean;
  enabled: boolean;
}

export interface FeaturesView {
  plan: string;
  features: FeatureState[];
}

export const useFeatures = () =>
  useQuery({ queryKey: [FEATURES_PATH], queryFn: () => api<FeaturesView>(FEATURES_PATH) });

/** Whether the feature runs now; false while loading, so a Pro section never flashes. */
export function useFeatureOn(feature: FeatureKey): boolean {
  const features = useFeatures();
  return features.data?.features.some((s) => s.feature === feature && s.enabled) ?? false;
}

export function useSaveFeature() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ feature, enabled }: { feature: FeatureKey; enabled: boolean }) =>
      api<FeaturesView>(FEATURES_PATH, { method: PUT, body: { features: { [feature]: enabled } } }),
    onSuccess: (data) => client.setQueryData([FEATURES_PATH], data),
  });
}
