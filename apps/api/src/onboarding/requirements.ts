import {
  activationBlocker,
  checkSetup,
  OnboardingStep,
  SetupIssueCode,
  StepStatus,
} from '@app/core';
import { ChannelStatus, TenantStatus, type Tx } from '@app/db';
import { ErrorCode } from '../http.ts';
import { setupSnapshot } from '../setup/setup-snapshot.ts';

// Invite-only guided flow (H-37): the first step is the CPF/CNPJ (one trial per document, RF-81),
// and the assistant is activated only with the WhatsApp connected (H-22). Hours need a grid (H-39).

export async function whatsappConnected(tx: Tx): Promise<boolean> {
  return (await tx.channel.count({ where: { status: ChannelStatus.connected } })) > 0;
}

export async function hoursSet(tx: Tx): Promise<boolean> {
  return (await tx.availabilityRule.count()) > 0;
}

export async function documentSet(tx: Tx, tenantId: string): Promise<boolean> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { document: true },
  });
  return tenant.document !== null;
}

/** Why this step cannot be marked done yet, or null. Skipping never needs anything. */
export async function stepBlocked(
  tx: Tx,
  { tenantId, step, status }: { tenantId: string; step: OnboardingStep; status: StepStatus },
): Promise<ErrorCode | null> {
  if (status !== StepStatus.done) return null;
  switch (step) {
    case OnboardingStep.account:
      return (await documentSet(tx, tenantId)) ? null : ErrorCode.documentRequired;
    case OnboardingStep.whatsapp:
      return (await whatsappConnected(tx)) ? null : ErrorCode.whatsappNotConnected;
    // Without the tour (owner, 03/12/2026) nothing orders the steps: activation checks both.
    case OnboardingStep.activation:
      return (await activationBlocked(tx, tenantId)) ?? firstMonthMissing(tx, tenantId);
    // Without a weekly grid the assistant has no hours to state and no slot to offer.
    case OnboardingStep.hours:
      return (await hoursSet(tx)) ? null : ErrorCode.hoursRequired;
    default:
      return null;
  }
}

/**
 * Owner, 03/12/2026: turning the assistant on charges the first month, so a consultório still in
 * setup marks this step through POST /api/billing/activation, never here.
 */
async function firstMonthMissing(tx: Tx, tenantId: string): Promise<ErrorCode | null> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { status: true, billingSubscriptionId: true },
  });
  const missing = tenant.status === TenantStatus.setup && tenant.billingSubscriptionId === null;
  return missing ? ErrorCode.firstMonthRequired : null;
}

const BLOCKER_ERROR: Readonly<Partial<Record<SetupIssueCode, ErrorCode>>> = {
  [SetupIssueCode.whatsappMissing]: ErrorCode.whatsappNotConnected,
  [SetupIssueCode.hoursMissing]: ErrorCode.hoursRequired,
  [SetupIssueCode.noVisibleService]: ErrorCode.servicesRequired,
  [SetupIssueCode.serviceWithoutProfessional]: ErrorCode.serviceWithoutProfessional,
};

/**
 * H-128: WhatsApp, a weekly grid, a visible service and someone to perform each one: what the
 * assistant needs to answer at all. Checked only when turning it on, never on one already on.
 */
export async function activationBlocked(tx: Tx, tenantId: string): Promise<ErrorCode | null> {
  const blocker = activationBlocker(checkSetup(await setupSnapshot(tx, tenantId)));
  return blocker ? (BLOCKER_ERROR[blocker] ?? null) : null;
}
