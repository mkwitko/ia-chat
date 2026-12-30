import { parseBusinessProfile, type BusinessProfile } from '../profile/business-profile.ts';
import { digitsBacked } from './numbers.ts';
import type { ApiRequest } from './requests.ts';
import { EMPTY, put, type SettingDef } from './setting-kinds.ts';
import type { ConfigState } from './state.ts';

// H-277: the business profile is one document, saved whole.

type Accepts = SettingDef['accepts'];
interface ProfileText {
  title: string;
  max: number;
  accepts?: Accepts;
}

/** The packages on sale. */
export const packagesOf = ({ profile }: ConfigState): BusinessProfile['packages'] =>
  parseBusinessProfile(profile.businessProfile).packages;

/** The business profile saved whole with some fields replaced. */
export function profileRequest(state: ConfigState, changed: Partial<BusinessProfile>): ApiRequest {
  const { name: business, cancelNoticeMinutes, businessProfile } = state.profile;
  const profile = { ...parseBusinessProfile(businessProfile), ...changed };
  return put('/api/profile', { name: business, cancelNoticeMinutes, profile });
}

type TextKey = {
  [K in keyof BusinessProfile]-?: string extends NonNullable<BusinessProfile[K]> ? K : never;
}[keyof BusinessProfile];

/** A free text of the business profile; empty clears it. */
export function profileText(
  key: TextKey,
  { title, max, accepts = digitsBacked }: ProfileText,
): SettingDef {
  return {
    title,
    format: `texto até ${String(max)} letras; vazio apaga`,
    accepts: (value, text) => value.length <= max && (!value || accepts(value, text)),
    current: (state) => parseBusinessProfile(state.profile.businessProfile)[key] ?? '',
    show: (value) => value || EMPTY,
    request: (value, state) => profileRequest(state, { [key]: value || undefined }),
  };
}
