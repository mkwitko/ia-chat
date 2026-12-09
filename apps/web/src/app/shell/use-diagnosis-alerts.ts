import { useNavigate } from 'react-router';
import { useDiagnoses } from '../diagnosis/diagnosis-api';
import { noticesOf } from '../diagnosis/diagnosis-model';
import type { ServiceAlert } from './alert-bar';

/**
 * H-175, H-176: what the self-diagnosis found (failures, a spike of handoffs, a calendar that no
 * longer matches), each with the button that opens the place to act. They come after the three
 * that stop the service outright; the API sends the most serious first.
 */
export function useDiagnosisAlerts(): ServiceAlert[] {
  const items = useDiagnoses().data?.items ?? [];
  const navigate = useNavigate();
  return noticesOf(items).map(({ message, action, to }) => ({
    message,
    action,
    onAction: () => void navigate(to),
  }));
}
