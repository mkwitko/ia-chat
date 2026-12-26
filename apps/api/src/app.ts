import type { AiGateway } from '@app/ai';
import {
  createChannelSender,
  createTemplateSender,
  wahaConfig,
  type ChannelSend,
  type ChannelSendTemplate,
  type WahaConfig,
} from '@app/channels';
import { NodeEnv, channelTokenReader, whatsappSignupConfig, type BillingProvider } from '@app/core';
import type { AuditCalendarNow, ChatRescheduleArmer, Db } from '@app/db';
import type { Alert } from '@app/observability';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerAssistantSettingsRoutes } from './assistant/settings-routes.ts';
import { registerAnamnesis } from './anamnesis/register.ts';
import { registerBookingLink } from './booking-link/register.ts';
import { createAuth, type Auth } from './auth/auth.ts';
import { registerGoogleSyncRoute } from './agenda/google-sync-route.ts';
import { registerAgendaRoutes } from './agenda/register.ts';
import { registerAuthRoutes } from './auth/routes.ts';
import { registerCalendarRoutes } from './calendar/routes.ts';
import { setupCalendar } from './calendar/setup.ts';
import type { HealthDeps } from './health/health-routes.ts';
import { fastifyObservability, setupObservability } from './observability.ts';
import { registerControlRoutes } from './conversations/control-routes.ts';
import { registerInboxRoutes, type RemindHandoff } from './conversations/inbox-routes.ts';
import { registerReactivationRoutes } from './reactivation/reactivation-routes.ts';
import { mediaStoreOf, registerMediaRoute } from './conversations/media-route.ts';
import { registerContactDataRoutes } from './customers/contact-data.ts';
import { registerEraseMessagesRoute } from './customers/erase-messages.ts';
import { registerCustomerRoutes } from './customers/customers-routes.ts';
import { registerHomeRoutes } from './home/home-routes.ts';
import { registerResultsRoutes } from './results/results-routes.ts';
import { registerDiagnosisRoutes } from './diagnosis/diagnosis-routes.ts';
import { registerOperatorRoutes } from './operator/operator-routes.ts';
import { registerPushRoutes } from './push/push-routes.ts';
import { registerEventsRoute } from './realtime/events-route.ts';
import { createInboxHub } from './realtime/inbox-hub.ts';
import { devEmailSender } from './email/dev-sender.ts';
import type { EmailSender } from './email/outbox.ts';
import { registerInviteRoutes } from './invites/invite-routes.ts';
import { registerTeamInviteRoutes } from './team/team-invite-routes.ts';
import { registerOnboardingRoutes } from './onboarding/onboarding-routes.ts';
import { registerPrefillRoutes } from './onboarding/prefill/prefill-routes.ts';
import { fetchPage, type PageFetcher } from './onboarding/prefill/safe-fetch.ts';
import { registerSupportRoutes } from './support/support-routes.ts';
import { registerDocumentRoute } from './billing/document.ts';
import { registerKnowledgeRoutes } from './setup/knowledge-routes.ts';
import { registerUnansweredRoutes } from './setup/unanswered-routes.ts';
import { registerConfigTextRoutes } from './config-text/routes.ts';
import { registerFaqGenerateRoutes } from './setup/faq-generate-routes.ts';
import { registerMaterialRoutes } from './setup/material/material-routes.ts';
import { registerLocationRoutes } from './setup/location-routes.ts';
import { registerPlacesRoutes } from './setup/places-routes.ts';
import { registerProfessionalRoutes } from './setup/professionals-routes.ts';
import { registerProfessionalServiceRoutes } from './setup/professional-services-routes.ts';
import { registerReferralRoutes } from './growth/referral-routes.ts';
import { registerLeadFollowUpRoutes } from './growth/lead-follow-up-routes.ts';
import { registerReviewRequestRoutes } from './growth/review-request-routes.ts';
import { registerReminderRoutes } from './notifications/reminder-routes.ts';
import { registerFeatureRoutes } from './features/feature-routes.ts';
import { registerProfileRoutes } from './setup/profile-routes.ts';
import { registerServiceRoutes } from './setup/services-routes.ts';
import { registerSimulatorRoutes } from './simulator/simulator-routes.ts';
import { registerToneRoutes } from './setup/tone-routes.ts';
import { registerToneLearnRoutes } from './setup/tone-learn/learn-routes.ts';
import { registerMoney } from './billing/register.ts';
import { registerUsageRoutes } from './usage/usage-routes.ts';
import type { ApiEnv } from './env.ts';
import type { EnqueueInbound } from './webhooks/store.ts';
import { registerWaitlistIfConfigured } from './waitlist/waitlist-routes.ts';
import type { TurnstileVerifier } from './waitlist/turnstile.ts';
import { registerWhatsappWebhooks } from './webhooks/register.ts';
import { registerQrRoutes } from './whatsapp/qr-routes.ts';
import { registerWhatsappSignupRoutes } from './whatsapp/routes.ts';

/** One proxy in front: the edge. */
const TRUSTED_PROXY_HOPS = 1;

declare module 'fastify' {
  interface FastifyInstance {
    auth: Auth;
    db: Db;
    /** Logs, sends to Sentry and records a problem for the operator panel. */
    alert: Alert;
  }
}

export interface AppDeps extends HealthDeps {
  env: ApiEnv;
  db: Db;
  /** Defaults to printing emails in the log (development). */
  email?: EmailSender;
  /** Queues stored webhook batches for the worker; without it the webhook is off. */
  enqueueInbound?: EnqueueInbound;
  /** Sends the professional's messages. Defaults to the Cloud API (records only in dev without token). */
  send?: ChannelSend;
  /** RF-36: queues the handoff reminder after an approved draft hands off; absent in tests. */
  remindHandoff?: RemindHandoff;
  /** H-227: arms the chat reschedule check after the professional writes; absent in tests. */
  armReschedule?: ChatRescheduleArmer | undefined;
  /** H-237: runs one tenant's calendar audit now; absent in tests. */
  auditCalendarNow?: AuditCalendarNow;
  /** Sends approved templates (reactivation, H-57). Defaults like `send`. */
  sendTemplate?: ChannelSendTemplate;
  /** Model access of the simulator (spec 10); without it the simulator answers 503. */
  simulatorGateway?: AiGateway;
  /** Checks Turnstile tokens of the public waitlist form. Defaults to Cloudflare's siteverify. */
  verifyTurnstile?: TurnstileVerifier;
  /** Asaas (E-25); without it billing is off and the routes answer 503. */
  billing?: BillingProvider;
  /** Test seam; defaults to log + Sentry + ops_events. */
  alert?: Alert;
  /** Test seam: the R2 media store; defaults to the one in the env. */
  mediaStore?: ReturnType<typeof mediaStoreOf>;
  /** Test seam: the `fetch` used for the Asaas sub-account calls (H-210). */
  paymentsFetch?: typeof fetch;
  /** H-210: pushes "Pagamento recebido" to the professional; absent in tests. */
  notifyPatientPaid?: (tenantId: string) => Promise<void>;
  /** Test seam: the `fetch` used for Google (OAuth and Calendar). */
  calendarFetch?: typeof fetch;
  /** Test seam: the `fetch` used for the Graph API in Embedded Signup (E-24). */
  metaFetch?: typeof fetch;
  /** Test seam: the WAHA gateway (E-09b), with a fake fetch. */
  waha?: WahaConfig;
  /** Test seam: reads the owner's page for the onboarding prefill (spec 09). */
  prefillFetch?: PageFetcher;
}

export function buildApp(deps: AppDeps): FastifyInstance {
  const { env, db, email } = deps;
  // Behind the edge (Caddy), which sets X-Forwarded-For to Cloudflare's CF-Connecting-IP.
  const app = Fastify({
    ...fastifyObservability(env),
    trustProxy: (_address: string, hop: number) => hop < TRUSTED_PROXY_HOPS,
  });
  app.decorate('db', db);
  setupObservability(app, deps);
  setupCalendar(app, deps);
  app.decorate('operatorEmails', env.OPERATOR_EMAILS);
  const sender = email ?? devEmailSender(app.log);
  app.decorate('auth', createAuth({ env, db, email: sender }));
  registerAuthRoutes(app, env.WEB_ORIGIN);
  registerInviteRoutes(app, env, sender);
  registerTeamInviteRoutes(app);
  registerOperatorRoutes(app);
  registerControlRoutes(app);
  registerModelRoutes(app, deps);
  registerSettingsRoutes(app, deps.billing);
  registerGoogleSyncRoute(app, deps.auditCalendarNow);
  registerWaitlistIfConfigured(app, deps);
  registerReferralRoutes(app, { siteOrigin: env.SITE_ORIGIN });
  registerAnamnesis(app, env);
  registerBookingLink(app, env);
  registerInbox(app, deps);
  registerPushRoutes(app, { publicKey: env.PUSH_VAPID_PUBLIC_KEY });
  const hub = createInboxHub(env.DATABASE_URL, app.log);
  registerEventsRoute(app, hub);
  app.addHook('onClose', () => hub.close());
  registerWhatsappWebhooks(app, deps);
  registerQrRoutes(app, { waha: deps.waha ?? wahaConfig(env) });
  registerMoney(app, deps);
  registerSupportRoutes(app, { whatsapp: env.SUPPORT_WHATSAPP, email: env.SUPPORT_EMAIL });
  registerWhatsappSignupRoutes(app, {
    config: whatsappSignupConfig(env),
    fetch: deps.metaFetch,
    gateway: deps.simulatorGateway,
  });
  return app;
}

/** The inbox: thread, drafts, sending as the professional, and the patient's media (E-10). */
function registerInbox(app: FastifyInstance, deps: AppDeps): void {
  const { env, send, sendTemplate, mediaStore, remindHandoff, armReschedule } = deps;
  const config = {
    accessToken: env.META_ACCESS_TOKEN,
    readChannelToken: channelTokenReader(env.META_TOKEN_KEY),
    waha: wahaConfig(env),
    devFallback: env.NODE_ENV !== NodeEnv.production,
    log: (fields: object, message: string) => {
      app.log.info(fields, message);
    },
  };
  const inbox = { send: send ?? createChannelSender(config), remindHandoff, armReschedule };
  registerInboxRoutes(app, inbox);
  registerReactivationRoutes(app, { sendTemplate: sendTemplate ?? createTemplateSender(config) });
  const store = mediaStore ?? mediaStoreOf(env);
  registerMediaRoute(app, store);
  registerEraseMessagesRoute(app, store);
  registerContactDataRoutes(app, store);
}

/** Panel routes that call the model: the simulator and the onboarding prefill (spec 09, 10). */
function registerModelRoutes(app: FastifyInstance, deps: AppDeps): void {
  registerSimulatorRoutes(app, { gateway: deps.simulatorGateway });
  registerUnansweredRoutes(app, { gateway: deps.simulatorGateway });
  registerFaqGenerateRoutes(app, { gateway: deps.simulatorGateway });
  registerConfigTextRoutes(app, { gateway: deps.simulatorGateway });
  registerResultsRoutes(app, { gateway: deps.simulatorGateway });
  registerToneLearnRoutes(app, { gateway: deps.simulatorGateway });
  const pages = deps.prefillFetch ?? fetchPage;
  registerPrefillRoutes(app, { gateway: deps.simulatorGateway, fetchPage: pages });
  registerMaterialRoutes(app, { fetchPage: pages });
}

/** Panel settings and agenda: each module registers its own guarded routes. */
function registerSettingsRoutes(app: FastifyInstance, billing?: BillingProvider): void {
  registerAssistantSettingsRoutes(app);
  registerServiceRoutes(app);
  registerLocationRoutes(app);
  registerPlacesRoutes(app);
  registerProfessionalRoutes(app, billing);
  registerProfessionalServiceRoutes(app);
  registerProfileRoutes(app);
  registerLeadFollowUpRoutes(app);
  registerReviewRequestRoutes(app);
  registerReminderRoutes(app);
  registerFeatureRoutes(app);
  registerKnowledgeRoutes(app);
  registerOnboardingRoutes(app);
  registerDocumentRoute(app);
  registerToneRoutes(app);
  registerUsageRoutes(app);
  registerAgendaRoutes(app);
  registerCustomerRoutes(app);
  registerHomeRoutes(app);
  registerDiagnosisRoutes(app);
  registerCalendarRoutes(app);
}
