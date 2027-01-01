import type { AgentBusiness } from '@app/ai';
import { parseBusinessProfile, PAYMENT_METHOD_LABEL, SERVICE_FORMAT_LABEL } from '@app/core';
import { outsideLines } from './outside.ts';

interface Rows {
  team: readonly { name: string }[];
  otherPlaces: readonly { name: string; address: string; arrivalInstructions: string | null }[];
}

/** M-04: the tenant's business profile column plus its team and extra places, for the prompt. */
export function businessOf(raw: unknown, { team, otherPlaces }: Rows): AgentBusiness {
  const profile = parseBusinessProfile(raw);
  return {
    description: profile.description,
    areas: profile.areas,
    phone: profile.phone,
    website: profile.website,
    social: profile.social,
    otherSocial: profile.otherSocial,
    paymentMethods: profile.paymentMethods.map((method) => PAYMENT_METHOD_LABEL[method]),
    cancellationPolicy: profile.cancellationPolicy,
    welcomeMessage: profile.welcomeMessage,
    packages: profile.packages,
    serviceFormats: profile.serviceFormats.map((format) => SERVICE_FORMAT_LABEL[format]),
    homeArea: profile.homeArea,
    insurances: profile.insurances,
    privateOnly: profile.privateOnly,
    reimbursementReceipt: profile.reimbursementReceipt,
    audience: profile.audience,
    preparation: profile.preparation,
    outside: outsideLines(profile),
    team: team.map((member) => member.name),
    otherPlaces: otherPlaces.map((place) => ({
      name: place.name,
      address: place.address,
      ...(place.arrivalInstructions ? { arrival: place.arrivalInstructions } : {}),
    })),
  };
}
