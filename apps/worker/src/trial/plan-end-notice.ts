import {
  formatPlanEnd,
  MS_PER_DAY,
  PLAN_END_WARNING_DAYS,
  planEndEmail,
  planEndStage,
  PlanEndCopy,
  PlanEndNotice,
  type EmailSender,
} from '@app/core';
import { AlertEvent, type Alert } from '@app/observability';
import { TenantStatus, type Db, type Prisma } from '@app/db';
import type { Deliver } from '../notify/push.ts';
import { sweepPlanEnds } from './plan-end.ts';
import { ownerEmail } from './owner-email.ts';

/** Where the owner talks to us (the panel's "Ajuda" screen); same path as `Route.support`. */
const SUPPORT_PATH = '/mais/ajuda';
const PUSH_REASON = 'plan_end';
const PUSH_TAG = 'plan-end';
const NOTICE_FAILED = 'plan_end_notice';
/** An account restricted long before this notice existed gets no "ended" message. */
const ENDED_GRACE_DAYS = 2;

const COLUMN = {
  [PlanEndNotice.week]: 'planNoticeWeekSentAt',
  [PlanEndNotice.day]: 'planNoticeDaySentAt',
  [PlanEndNotice.ended]: 'planNoticeEndedSentAt',
} as const satisfies Record<PlanEndNotice, string>;

/** A later notice makes the earlier ones moot (a late sweep never sends the week one after the day one). */
const CLAIMS = {
  [PlanEndNotice.week]: [COLUMN.week],
  [PlanEndNotice.day]: [COLUMN.week, COLUMN.day],
  [PlanEndNotice.ended]: [COLUMN.week, COLUMN.day, COLUMN.ended],
} as const satisfies Record<PlanEndNotice, readonly string[]>;

/** The status the account has while each notice applies (the end one follows the restriction). */
const STATUS = {
  [PlanEndNotice.week]: TenantStatus.active,
  [PlanEndNotice.day]: TenantStatus.active,
  [PlanEndNotice.ended]: TenantStatus.restricted,
} as const satisfies Record<PlanEndNotice, TenantStatus>;

const DUE_SELECT = {
  id: true,
  status: true,
  planEndsAt: true,
  planNoticeWeekSentAt: true,
  planNoticeDaySentAt: true,
  planNoticeEndedSentAt: true,
} as const;

type DueTenant = Prisma.TenantGetPayload<{ select: typeof DUE_SELECT }>;

export interface PlanNoticeDeps {
  db: Db;
  email: EmailSender;
  deliver: Deliver;
  now: Date;
  alert: Alert;
  /** Tests: limits the pass to one tenant (the dev database holds thousands). */
  onlyTenantId?: string;
}

function notice(stage: PlanEndNotice, endsOn: string) {
  const ended = stage === PlanEndNotice.ended;
  return {
    title: ended ? PlanEndCopy.endedTitle : PlanEndCopy.soonTitle,
    body: ended ? PlanEndCopy.endedBody : PlanEndCopy.soonBody(endsOn),
    url: SUPPORT_PATH,
    tag: PUSH_TAG,
    urgent: false,
  };
}

async function sendNotice(deps: PlanNoticeDeps, tenant: DueTenant, stage: PlanEndNotice) {
  const { id: tenantId, planEndsAt: endsAt } = tenant;
  if (!endsAt) return;
  const endsOn = formatPlanEnd(endsAt);
  const to = await ownerEmail(deps.db, tenantId);
  if (to) await deps.email.send(planEndEmail({ to, stage, endsOn }));
  await deps.deliver(tenantId, notice(stage, endsOn), { reason: PUSH_REASON });
}

/**
 * H-183: one claim per notice (a conditional update before the send), so two sweeps never both
 * send; if the e-mail fails the claim is released and the next sweep tries again.
 */
async function noticeOne(deps: PlanNoticeDeps, tenant: DueTenant): Promise<boolean> {
  const stage = planEndStage(tenant.planEndsAt, deps.now);
  if (!stage || tenant.status !== STATUS[stage]) return false;
  const [column] = CLAIMS[stage].slice(-1);
  if (!column || tenant[column] !== null) return false;
  const claim = Object.fromEntries(CLAIMS[stage].map((c) => [c, deps.now]));
  const claimed = await deps.db.client.tenant.updateMany({
    where: { id: tenant.id, [column]: null },
    data: claim,
  });
  if (claimed.count === 0) return false;
  try {
    await sendNotice(deps, tenant, stage);
  } catch (error) {
    await deps.db.client.tenant.update({
      where: { id: tenant.id },
      data: Object.fromEntries(CLAIMS[stage].map((c) => [c, tenant[c]])),
    });
    throw error;
  }
  return true;
}

/** Runs after `sweepPlanEnds` (the end notice follows the restriction). Returns how many were sent. */
export async function noticePlanEnds(deps: PlanNoticeDeps): Promise<number> {
  const { now } = deps;
  const tenants = await deps.db.client.tenant.findMany({
    where: {
      billingSubscriptionId: null,
      planEndsAt: {
        gte: new Date(now.getTime() - ENDED_GRACE_DAYS * MS_PER_DAY),
        lte: new Date(now.getTime() + PLAN_END_WARNING_DAYS * MS_PER_DAY),
      },
      ...(deps.onlyTenantId ? { id: deps.onlyTenantId } : {}),
    },
    select: DUE_SELECT,
  });
  let sent = 0;
  // One at a time: a parallel burst would starve the connection pool.
  for (const tenant of tenants) {
    try {
      if (await noticeOne(deps, tenant)) sent += 1;
    } catch (error) {
      deps.alert(AlertEvent.jobFailed, { tenantId: tenant.id, code: NOTICE_FAILED }, error);
    }
  }
  return sent;
}

/** The hourly pass: restrict the plans that ended, then tell the owners. Counts for the log. */
export async function runPlanEnds(deps: PlanNoticeDeps) {
  const planEnded = await sweepPlanEnds(deps);
  return { planEnded, planNotices: await noticePlanEnds(deps) };
}
