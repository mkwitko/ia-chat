import {
  checkSetup,
  configGaps,
  type ApiRequest,
  type ConfigGap,
  type ConfigState,
} from '@app/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ACT_AS_HEADER } from '../auth/operator-tenant.ts';
import { HttpStatus } from '../http.ts';
import { setupSnapshot } from '../setup/setup-snapshot.ts';
import { tenantOf } from '../setup/guarded.ts';

// H-109: "Aplicar" goes through the same routes the forms use. The caller runs them in process
// with the owner's own session, so permission, validation and audit are the routes' own.

export interface ApiCaller {
  get: (url: string) => Promise<unknown>;
  /** The status the route answered; 2xx means the change is in. */
  send: (request: ApiRequest) => Promise<number>;
}

const JSON_TYPE = 'application/json';

export function callerFor(app: FastifyInstance, request: FastifyRequest): ApiCaller {
  const actAs = request.headers[ACT_AS_HEADER];
  const headers = {
    // The operator inside a client's panel (H-209): the change is the client's, never their own.
    ...(actAs === undefined ? {} : { [ACT_AS_HEADER]: actAs }),
    cookie: request.headers.cookie ?? '',
    authorization: request.headers.authorization ?? '',
    'content-type': JSON_TYPE,
  };
  return {
    get: async (url) => (await app.inject({ method: 'GET', url, headers })).json(),
    send: async ({ method, url, payload }) =>
      (await app.inject({ method, url, headers, payload })).statusCode,
  };
}

export const succeeded = (status: number): boolean => status < HttpStatus.badRequest;

interface Fetched {
  services: { services: ConfigState['services'] };
  availability: { timezone: string; rules: ConfigState['rules']; offerNearVisits: boolean };
  knowledge: { items: ConfigState['knowledge'] };
  profile: { name: string; cancelNoticeMinutes: number; profile: unknown };
  location: { location: ConfigState['place'] };
  tone: ConfigState['tone'];
}

const TODAY_LOCALE = 'en-CA'; // yields YYYY-MM-DD

/** Today on the clinic's wall clock. */
export const todayIn = (timezone: string, now: Date): string =>
  new Intl.DateTimeFormat(TODAY_LOCALE, { timeZone: timezone }).format(now);

/** What the account holds now, read through the GET routes the screens use. */
export async function loadConfigState(caller: ApiCaller, now: Date): Promise<ConfigState> {
  const [services, availability, knowledge, profile, location, tone] = (await Promise.all([
    caller.get('/api/services'),
    caller.get('/api/availability'),
    caller.get('/api/knowledge'),
    caller.get('/api/profile'),
    caller.get('/api/location'),
    caller.get('/api/tone'),
  ])) as [
    Fetched['services'],
    Fetched['availability'],
    Fetched['knowledge'],
    Fetched['profile'],
    Fetched['location'],
    Fetched['tone'],
  ];
  return {
    today: todayIn(availability.timezone, now),
    services: services.services,
    rules: availability.rules,
    knowledge: knowledge.items,
    profile: {
      name: profile.name,
      cancelNoticeMinutes: profile.cancelNoticeMinutes,
      businessProfile: profile.profile,
    },
    nearVisits: availability.offerNearVisits,
    place: location.location,
    tone,
  };
}

/** What is missing now, in the order the chat asks (H-276). */
export async function loadGaps(request: FastifyRequest, state: ConfigState): Promise<ConfigGap[]> {
  const tenant = tenantOf(request);
  const snapshot = await tenant.withTenant((tx) => setupSnapshot(tx, tenant.tenantId));
  return configGaps(checkSetup(snapshot), state);
}
