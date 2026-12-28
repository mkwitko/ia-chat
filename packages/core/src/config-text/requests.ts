import { ChangeKind, ProfileField, type Change } from './change.ts';
import { placeRequest, toneRequest } from './requests-extra.ts';
import { accountRequest } from './requests-account.ts';
import { rulesOf, type ConfigState } from './state.ts';

// Each change as the request the normal form would send. "Aplicar" runs exactly these through
// the API (same validation, permission and audit), so there is no second write path.

export interface ApiRequest {
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  payload?: object;
}

type Of<K extends ChangeKind> = Extract<Change, { kind: K }>;
const TIME_OFF_BLOCK = 'block';

function availability(change: Of<'availability'>, state: ConfigState): ApiRequest {
  const { weekday, professionalId } = change;
  const others = rulesOf(state, professionalId).filter((rule) => rule.weekday !== weekday);
  const mine = change.windows.map((one) => ({ weekday, ...one }));
  return {
    method: 'PUT',
    url: '/api/availability',
    payload: { rules: [...others, ...mine], professionalId },
  };
}

function service(change: Of<'service'>, state: ConfigState): ApiRequest | null {
  const found = state.services.find((one) => one.id === change.serviceId);
  if (!found) return null;
  return {
    method: 'PUT',
    url: `/api/services/${found.id}`,
    payload: {
      name: found.name,
      visibleToPatient: found.visibleToPatient,
      durationMinutes: change.durationMinutes ?? found.durationMinutes,
      priceCents: change.priceCents ?? found.priceCents,
    },
  };
}

function timeOff(change: Of<'time_off'>): ApiRequest {
  const { fromDay, toDay, fromTime, toTime, professionalId } = change;
  const reason = change.reason ?? null;
  return {
    method: 'POST',
    url: '/api/time-offs',
    payload: { kind: TIME_OFF_BLOCK, fromDay, toDay, fromTime, toTime, reason, professionalId },
  };
}

function faqAdd({ question, answer, pendingIds: ids }: Of<'faq_add'>): ApiRequest {
  const payload = { question, answer };
  return ids
    ? { method: 'POST', url: '/api/knowledge/unanswered/approve', payload: { ...payload, ids } }
    : { method: 'POST', url: '/api/knowledge', payload };
}

function faqEdit(change: Of<'faq_edit'>, state: ConfigState): ApiRequest | null {
  const found = state.knowledge.find((item) => item.id === change.knowledgeId);
  if (!found) return null;
  const payload = { question: found.question, answer: change.answer };
  return { method: 'PUT', url: `/api/knowledge/${found.id}`, payload };
}

function profile(change: Of<'profile'>, state: ConfigState): ApiRequest {
  const { name, cancelNoticeMinutes, businessProfile } = state.profile;
  const isName = change.field === ProfileField.name;
  return {
    method: 'PUT',
    url: '/api/profile',
    payload: {
      name: isName ? change.value : name,
      cancelNoticeMinutes: isName ? cancelNoticeMinutes : Number(change.value),
      profile: businessProfile,
    },
  };
}

/** Null when the target no longer exists (the account moved since the proposal). */
export function requestFor(change: Change, state: ConfigState): ApiRequest | null {
  switch (change.kind) {
    case ChangeKind.availability:
      return availability(change, state);
    case ChangeKind.service:
      return service(change, state);
    case ChangeKind.timeOff:
      return timeOff(change);
    case ChangeKind.faqAdd:
      return faqAdd(change);
    case ChangeKind.faqEdit:
      return faqEdit(change, state);
    case ChangeKind.profile:
      return profile(change, state);
    case ChangeKind.serviceAdd: {
      const { name, priceCents, durationMinutes } = change;
      const payload = { name, priceCents, durationMinutes, visibleToPatient: true };
      return { method: 'POST', url: '/api/services', payload };
    }
    case ChangeKind.place:
      return placeRequest(change, state);
    case ChangeKind.nearVisits:
      return {
        method: 'PUT',
        url: '/api/agenda/near-visits',
        payload: { enabled: change.enabled },
      };
    case ChangeKind.tone:
      return toneRequest(change, state);
    default:
      return accountRequest(change, state);
  }
}
