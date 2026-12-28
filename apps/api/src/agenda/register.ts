import type { FastifyInstance } from 'fastify';
import { registerBusyRoute } from './busy-route.ts';
import { registerAvailabilityRoutes } from './availability-routes.ts';
import { registerAttendanceRoute } from './attendance-route.ts';
import { registerBookingRoutes } from './booking-routes.ts';
import { registerLinkEventRoute } from './link-event-route.ts';
import { registerChatRescheduleRoute } from './chat-reschedule-route.ts';
import { registerChatVisitsRoute } from './chat-visits-route.ts';
import { registerExceptionRoutes } from './exception-routes.ts';
import { registerTimeOffRoutes } from './time-off-routes.ts';
import { registerAgendaViewRoutes } from './view-routes.ts';
import { registerWaitlistRoutes } from './waitlist-routes.ts';

/** E-22b, E-23 and M-09: agenda view, manual booking, availability, blocks, vacation, waitlist. */
export function registerAgendaRoutes(app: FastifyInstance): void {
  registerAgendaViewRoutes(app);
  registerBusyRoute(app);
  registerBookingRoutes(app);
  registerLinkEventRoute(app);
  registerChatRescheduleRoute(app);
  registerAttendanceRoute(app);
  registerAvailabilityRoutes(app);
  registerExceptionRoutes(app);
  registerTimeOffRoutes(app);
  registerWaitlistRoutes(app);
  registerChatVisitsRoute(app);
}
