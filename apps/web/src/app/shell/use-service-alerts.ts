import { useNavigate } from 'react-router';
import { AlertCopy } from '@/copy';
import { Route } from '@/routes';
import { useOnboarding } from '../onboarding/onboarding-api';
import type { ServiceAlert } from './alert-bar';
import { useWhatsappConnected } from './service-status';
import { useCalendarAlert } from './use-calendar-alert';
import { useDiagnosisAlerts } from './use-diagnosis-alerts';
import { usePlanEndAlert } from './use-plan-end-alert';
import { usePushAlert } from './use-push-alert';

function useWhatsappAlert(): ServiceAlert | null {
  const connected = useWhatsappConnected();
  const setupDone = useOnboarding().data?.current === null;
  const navigate = useNavigate();
  if (connected !== false || !setupDone) return null;
  return {
    message: AlertCopy.whatsappDisconnected,
    action: AlertCopy.reconnect,
    onAction: () => void navigate(Route.clinicWhatsapp),
  };
}

/** What stops the service, most serious first. The panel shows only the first one. */
export function useServiceAlerts(): ServiceAlert[] {
  const alerts = [useWhatsappAlert(), useCalendarAlert(), usePlanEndAlert(), usePushAlert()];
  const outright = alerts.filter((alert): alert is ServiceAlert => alert !== null);
  return [...outright, ...useDiagnosisAlerts()];
}
