import { AlertEvent, type Alert } from '@app/observability';
import { CALENDAR_DOWN } from '../notify/email-fallback.ts';
import type { Deliver } from '../notify/push.ts';
import type { Notice } from '../notify/reasons.ts';

// H-249: Google refused the tenant's token for good. The assistant stops offering times, and until
// now only a banner in the panel said so. The resolver raises the alert once per disconnection.

const NOTICE: Notice = {
  title: 'Google Agenda desconectada',
  body: 'O assistente não consegue ver seus horários e parou de marcar. Toque para conectar de novo.',
  url: '/mais/consultorio/google-agenda',
  tag: CALENDAR_DOWN,
  urgent: true,
};

/** The same alert; a disconnected calendar also reaches the professional. */
export function withCalendarNotice(alert: Alert, deliver: Deliver): Alert {
  return (event, context, cause) => {
    alert(event, context, cause);
    if (event !== AlertEvent.calendarDisconnected || !context?.tenantId) return;
    deliver(context.tenantId, NOTICE, { reason: CALENDAR_DOWN }).catch((error: unknown) => {
      alert(AlertEvent.jobFailed, { ...context, code: CALENDAR_DOWN }, error);
    });
  };
}
