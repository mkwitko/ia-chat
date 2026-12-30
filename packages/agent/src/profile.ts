import type { AgentProfile } from '@app/ai';
import {
  activeSteps,
  mergePolicies,
  parsePlaybook,
  parseBusinessProfile,
  parsePolicy,
  parseToneAnswers,
  type ToneAnswers,
  SPECIALTY_OPTIONS,
  type OutsideHours,
  TemplateId,
  type ServiceDetailKey,
  type SpecialtyPolicy,
  LateMove,
} from '@app/core';
import { businessOf } from './business.ts';
import type { Plan, Tx } from '@app/db';
import { cancellationText, hoursLines, type HoursRule } from './hours.ts';
import { HEALTH_URGENCY_TERMS } from './prefilter.ts';

/** The tenant-wide part of the agent context: the same for a real chat and the simulator. */
export interface TenantContext {
  tenantId: string;
  autonomy: string;
  plan: Plan;
  timezone: string;
  profile: AgentProfile;
  urgencyTerms: string[];
  forbiddenTerms: string[];
  /** The owner's tone answers, so the simulator can try another formality (nothing saved). */
  toneAnswers: ToneAnswers;
  /** H-70: what the owner chose for messages outside the business hours. */
  outsideHours: OutsideHours;
  /** The professional's weekly rules, to tell whether the clinic is open now. */
  availability: HoursRule[];
  /** Names that stay out of traces: the professional's; a conversation adds the contact's. */
  personalNames: string[];
}

export async function loadTenantContext(tx: Tx, tenantId: string): Promise<TenantContext> {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    include: { specialtyPolicy: true },
  });
  const policy = mergePolicies(
    parsePolicy(tenant.specialtyPolicy?.rules),
    await otherAreaPolicies(tx, tenant.businessProfile),
  );
  // "Outra área": the name the owner typed stands for the area in the prompt (H-68).
  const key = tenant.specialtyPolicy?.specialty;
  const typed = parseBusinessProfile(tenant.businessProfile).mainArea;
  const specialty = key === TemplateId.outra ? (typed ?? key) : key;
  const { profile, availability, tone } = await loadProfile(tx, { tenant, policy, specialty });
  return {
    tenantId: tenant.id,
    autonomy: tenant.autonomy,
    plan: tenant.plan,
    timezone: tenant.timezone,
    profile,
    urgencyTerms: urgencyTermsOf(policy),
    // H-70: the owner's never-list is checked in the output like the area's forbidden terms.
    forbiddenTerms: [...policy.forbiddenTerms, ...tone.neverWords],
    toneAnswers: tone,
    outsideHours: tone.outsideHours,
    availability,
    personalNames: [profile.professionalName],
  };
}

/** H-68: the other areas the owner picked from the list bring their safety rules along. */
async function otherAreaPolicies(tx: Tx, businessProfile: unknown): Promise<SpecialtyPolicy[]> {
  const areas = new Set(parseBusinessProfile(businessProfile).areas);
  const keys = SPECIALTY_OPTIONS.filter((option) => areas.has(option.label)).map(
    (option) => option.specialty,
  );
  if (keys.length === 0) return [];
  const rows = await tx.specialtyPolicy.findMany({ where: { specialty: { in: keys } } });
  return rows.map((row) => parsePolicy(row.rules));
}

/** The general urgency terms count in every area (H-69); the areas add their own. */
function urgencyTermsOf(policy: SpecialtyPolicy): string[] {
  return [...HEALTH_URGENCY_TERMS, ...policy.urgencyTerms];
}

interface ProfileSources {
  tenant: {
    name: string;
    assistantName: string;
    identityMode: AgentProfile['identity'];
    cancelNoticeMinutes: number;
    businessProfile: unknown;
  };
  policy: SpecialtyPolicy;
  specialty: string | undefined;
}

interface LoadedProfile {
  profile: AgentProfile;
  availability: HoursRule[];
  tone: ReturnType<typeof parseToneAnswers>;
}

async function loadProfile(
  tx: Tx,
  { tenant, policy, specialty }: ProfileSources,
): Promise<LoadedProfile> {
  const team = await tx.professional.findMany({ orderBy: { createdAt: 'asc' } });
  const professional = team[0];
  const services = await tx.service.findMany({
    where: { active: true, visibleToPatient: true },
    orderBy: { name: 'asc' },
  });
  const [location, ...otherPlaces] = await tx.location.findMany({ orderBy: { createdAt: 'asc' } });
  const knowledge = await tx.knowledgeItem.findMany({
    where: { active: true, answer: { not: null } },
    orderBy: { createdAt: 'asc' },
  });
  const playbook = await tx.assistantPlaybook.findFirst({ select: { steps: true } });
  // The professional's weekly rules; without any, the assistant has no hours to state.
  const rules = professional
    ? await tx.availabilityRule.findMany({ where: { professionalId: professional.id } })
    : [];
  const profile: AgentProfile = {
    identity: tenant.identityMode,
    assistantName: tenant.assistantName,
    professionalName: professional?.name ?? tenant.name,
    specialty,
    sensitivity: policy.sensitivity,
    vocabulary: policy.vocabulary,
    tone: professional?.toneOfVoice ?? undefined,
    examples: professional?.messageExamples ?? [],
    services: services.map(serviceOf),
    pricesForbidden: policy.pricesForbidden,
    hours: hoursLines(rules),
    cancellationRule: noticeRule(tenant),
    address: location?.address,
    arrival: location?.arrivalInstructions ?? undefined,
    knowledge: knowledge.map((item) => ({ question: item.question, answer: item.answer ?? '' })),
    business: businessOf(tenant.businessProfile, { team, otherPlaces }),
    playbook: activeSteps(parsePlaybook(playbook?.steps)),
  };
  return { profile, availability: rules, tone: parseToneAnswers(professional?.toneAnswers) };
}

/** H-301: what the assistant may still do once the notice to move has passed. */
const LATE_MOVE_TEXT: Readonly<Record<LateMove, string>> = {
  [LateMove.no]: '',
  [LateMove.sameDay]:
    'Depois do prazo de remarcar, ainda dá para trocar por outro horário livre no mesmo dia; para outro dia, só o profissional.',
  [LateMove.anyDay]: 'Depois do prazo de remarcar, ainda dá para trocar por outro horário livre.',
};

/** The minimum notices, in words; moving a visit may have its own (H-292). */
const noticeRule = (tenant: ProfileSources['tenant']): string | undefined =>
  [
    cancellationText(
      tenant.cancelNoticeMinutes,
      parseBusinessProfile(tenant.businessProfile).rescheduleNoticeMinutes,
    ),
    LATE_MOVE_TEXT[parseBusinessProfile(tenant.businessProfile).lateMove ?? LateMove.no],
  ]
    .filter(Boolean)
    .join(' ') || undefined;

function serviceOf(
  service: { id: string; name: string; durationMinutes: number; priceCents: number } & Required<
    Record<ServiceDetailKey, string | null>
  >,
): AgentProfile['services'][number] {
  return {
    id: service.id,
    name: service.name,
    minutes: service.durationMinutes,
    priceCents: service.priceCents,
    // H-80: the four short fields, as data for "o que preciso levar?".
    details: {
      whatToBring: service.whatToBring,
      preparation: service.preparation,
      attire: service.attire,
      cancellationPolicy: service.cancellationPolicy,
    },
  };
}
