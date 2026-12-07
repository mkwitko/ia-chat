import {
  AudioLines,
  CalendarX,
  ClipboardCheck,
  FileText,
  IdCard,
  KanbanSquare,
  ListOrdered,
  MessageCircleReply,
  Package,
  PiggyBank,
  QrCode,
  ReceiptText,
  Star,
  UserRoundPen,
  UserRoundPlus,
  type LucideIcon,
} from 'lucide-react';
import { FeatureKey } from './features-api';

/** A drawing per feature card (owner, 02/12/2026: "mais agradável visualmente e leve"). */
export const FEATURE_ICON: Readonly<Record<FeatureKey, LucideIcon>> = {
  [FeatureKey.audioTranscription]: AudioLines,
  [FeatureKey.pixDeposit]: QrCode,
  [FeatureKey.ocrPixReceipt]: ReceiptText,
  [FeatureKey.ocrIdCard]: IdCard,
  [FeatureKey.ocrMedicalRequest]: FileText,
  [FeatureKey.waitlist]: ListOrdered,
  [FeatureKey.packageBalance]: Package,
  [FeatureKey.recoveredReport]: PiggyBank,
  [FeatureKey.noShowFollowUp]: CalendarX,
  [FeatureKey.leadFollowUp]: MessageCircleReply,
  [FeatureKey.reviewRequest]: Star,
  [FeatureKey.reactivation]: UserRoundPlus,
  [FeatureKey.crm]: KanbanSquare,
  [FeatureKey.qualityReport]: ClipboardCheck,
  [FeatureKey.patientPreregistration]: UserRoundPen,
};
