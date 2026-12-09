export const HttpStatus = {
  ok: 200,
  created: 201,
  badRequest: 400,
  unauthorized: 401,
  /** No AI before the setup fee (owner, 07/12/2026, H-114). */
  paymentRequired: 402,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  /** A link that was used or expired (H-81). */
  gone: 410,
  unprocessable: 422,
  tooManyRequests: 429,
  internalError: 500,
  badGateway: 502,
  unavailable: 503,
} as const;

export const ErrorCode = {
  noSession: 'no_session',
  noActiveTenant: 'no_active_tenant',
  notAMember: 'not_a_member',
  forbidden: 'forbidden',
  /** Recursos (H-51): the feature is off for this tenant (plan or owner's choice). */
  featureOff: 'feature_off',
  authFailure: 'auth_failure',
  invalidRequest: 'invalid_request',
  notFound: 'not_found',
  staleDraft: 'stale_draft',
  sendFailed: 'send_failed',
  rateLimited: 'rate_limited',
  simulatorOff: 'simulator_off',
  noGrant: 'no_active_grant',
  documentTaken: 'document_taken',
  inviteClosed: 'invite_closed',
  whatsappNotConnected: 'whatsapp_not_connected',
  calendarOff: 'calendar_off',
  calendarNeedsReconnect: 'calendar_needs_reconnect',
  billingOff: 'billing_off',
  documentRequired: 'document_required',
  hoursRequired: 'hours_required',
  /** Activation (H-128): no active service the patient can see. */
  servicesRequired: 'services_required',
  /** Activation (H-128): a visible service nobody performs. */
  serviceWithoutProfessional: 'service_without_professional',
  noSubscription: 'no_subscription',
  alreadySubscribed: 'already_subscribed',
  /** The first month's charge is still open: the plan is fixed until it is paid. */
  firstChargeOpen: 'first_charge_open',
  /** Activation (owner, 03/12/2026): no plan chosen yet, so there is no setup fee to settle. */
  planRequired: 'plan_required',
  /** Activation: the setup fee's first installment is not confirmed yet. */
  setupFeeUnpaid: 'setup_fee_unpaid',
  /** The activation step is marked through the billing route, which charges the first month. */
  firstMonthRequired: 'first_month_required',
  billingFailed: 'billing_failed',
  whatsappOff: 'whatsapp_off',
  whatsappTaken: 'whatsapp_taken',
  whatsappFailed: 'whatsapp_failed',
  inUse: 'in_use',
  /** The plan has no room for another professional (founder/pricing.md). */
  planLimit: 'plan_limit',
  prefillOff: 'prefill_off',
  prefillFailed: 'prefill_failed',
  pasteText: 'paste_text',
  pageUnreadable: 'page_unreadable',
  suggestOff: 'suggest_off',
  suggestFailed: 'suggest_failed',
  historyNotOffered: 'history_not_offered',
  historyWindowClosed: 'history_window_closed',
  historyNotDone: 'history_not_done',
  /** H-81: the questionnaire is off, has no question on, or the key to store answers is missing. */
  anamnesisOff: 'anamnesis_off',
  /** H-81: the questionnaire link was already answered or expired. */
  linkClosed: 'link_closed',
  /** H-79: the text talks about health; it is never saved as an answer or a tone example. */
  healthContent: 'health_content',
  /** H-79: the tone already has the maximum number of examples. */
  toneFull: 'tone_full',
  /** H-107: no Pix key saved yet, so no charge code can be made. */
  pixKeyMissing: 'pix_key_missing',
  /** H-107: the item to charge (service or package) does not exist or has no price. */
  chargeItemMissing: 'charge_item_missing',
  /** H-107: the client has no conversation to send the charge to. */
  noConversation: 'no_conversation',
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
