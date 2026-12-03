import {
  currentStep,
  markStep,
  OnboardingStep,
  StepStatus,
  parsePolicy,
  parseProgress,
  STEP_ORDER,
  SPECIALTY_OPTIONS,
  type OnboardingProgress,
} from '@app/core';
import { Autonomy, TenantStatus, type Tx } from '@app/db';
import { checklistOf } from './checklist.ts';
import { documentSet, hoursSet, whatsappConnected } from './requirements.ts';

/** Saved onboarding progress of the tenant (server-side, so it resumes on any device). */
export async function readProgress(tx: Tx, tenantId: string): Promise<OnboardingProgress> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { onboardingProgress: true },
  });
  return parseProgress(tenant.onboardingProgress);
}

export async function saveProgress(
  tx: Tx,
  { tenantId, progress }: { tenantId: string; progress: OnboardingProgress },
): Promise<void> {
  await tx.tenant.update({ where: { id: tenantId }, data: { onboardingProgress: progress } });
}

interface StepChange {
  tenantId: string;
  step: OnboardingStep;
  status: StepStatus;
}

/** Marks one step; the caller checked `stepBlocked` (or, for activation, charged the first month). */
export async function completeStep(tx: Tx, { tenantId, step, status }: StepChange): Promise<void> {
  const progress = await readProgress(tx, tenantId);
  markStep(progress, { step, status, now: new Date() });
  await saveProgress(tx, { tenantId, progress });
  // Activation never leaves "approve before sending" (RF-13); nothing goes out on its own.
  // After the trial ended without subscription the assistant stays off (RF-88).
  if (step === OnboardingStep.activation && status === StepStatus.done)
    await tx.tenant.updateMany({
      where: { id: tenantId, status: { not: TenantStatus.restricted } },
      data: { autonomy: Autonomy.approve },
    });
}

export async function progressView(tx: Tx, tenantId: string) {
  const progress = await readProgress(tx, tenantId);
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: { specialtyPolicy: { select: { rules: true } } },
  });
  return {
    steps: STEP_ORDER.map((step) => ({ step, status: progress.steps[step] ?? null })),
    current: currentStep(progress),
    specialty: progress.specialty ?? null,
    pricesForbidden: parsePolicy(tenant.specialtyPolicy?.rules).pricesForbidden,
    specialties: SPECIALTY_OPTIONS,
    documentSet: await documentSet(tx, tenantId),
    whatsappConnected: await whatsappConnected(tx),
    hoursSet: await hoursSet(tx),
    checklist: await checklistOf(tx, tenantId),
  };
}
