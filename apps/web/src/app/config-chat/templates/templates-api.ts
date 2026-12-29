import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ProposedChange } from '../config-chat-api';
import type { TypedChange } from './template-types';

// Mirrors apps/api/src/config-text/template-routes.ts and core's chat-templates.ts (H-291).

export interface ServiceOption {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  visibleToPatient: boolean;
}
export interface ProfessionalOption {
  id: string;
  name: string;
  rules: { weekday: number; start: string; end: string }[];
  /** Weekdays arranged case by case. */
  onRequest: number[];
}
export interface SwitchOption {
  kind: string;
  key: string;
  title: string;
  on: boolean;
}
export interface ChatOptions {
  /** AAAA-MM-DD. */
  today: string;
  services: ServiceOption[];
  packages: { name: string; priceCents: number }[];
  discounts: { id: string; title: string; active: boolean }[];
  professionals: ProfessionalOption[];
  timeOffs: { id: string; text: string }[];
  switches: SwitchOption[];
  texts: { key: string; title: string; text: string; placeholders: string[] }[];
  settings: { reminders: string; returnAfterDays: string; reviewDelayHours: string };
}
export interface TemplateCard {
  changes: ProposedChange[];
  notes: string[];
}

const BASE = '/api/config-by-text';
const OPTIONS = `${BASE}/options`;

/** Read again on every opening: a screen may have changed something since. */
export const useChatOptions = () =>
  useQuery({
    queryKey: [OPTIONS],
    queryFn: () => api<ChatOptions>(OPTIONS),
    refetchOnMount: 'always',
  });

export const previewChanges = (changes: TypedChange[]) =>
  api<TemplateCard>(`${BASE}/preview`, { method: 'POST', body: { changes } });
