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
export interface VisitOption {
  id: string;
  title: string;
  /** AAAA-MM-DD. */
  day: string;
  started: boolean;
  serviceId: string;
  professionalId: string;
}
export interface TalkOption {
  id: string;
  title: string;
  withYou: boolean;
  personal: boolean;
  waiting: boolean;
}
/** GET /api/customers/returning. */
export interface ClientOption {
  id: string;
  name: string | null;
  phone: string | null;
  returning: boolean;
  email: string | null;
  origin: string;
  callName: string | null;
  preferredPeriod: string | null;
  preferredWeekdays: number[];
  tags: string[];
  lostReason: string | null;
  optedOut: boolean;
  packages: { id: string; name: string; sessions: number; used: number }[];
}
interface Titled {
  id: string;
  title: string;
}
export interface ChatOptions {
  /** AAAA-MM-DD. */
  today: string;
  services: ServiceOption[];
  packages: { name: string; priceCents: number; sessions: number | null }[];
  discounts: { id: string; title: string; active: boolean }[];
  professionals: ProfessionalOption[];
  timeOffs: { id: string; text: string }[];
  switches: SwitchOption[];
  texts: { key: string; title: string; text: string; placeholders: string[] }[];
  /** Every single-value setting and tone answer as it is now, by its key. */
  settings: Record<string, string>;
  tone: Record<string, string>;
  /** The answers of the closed ones. */
  choices: Record<string, { value: string; label: string }[]>;
  timezone: string;
  business: { name: string; cancelNoticeMinutes: number };
  places: { id: string; name: string; address: string; arrival: string }[];
  playbook: { text: string; enabled: boolean }[];
  playbookFull: boolean;
  neverWords: string[];
  faqs: { id: string; question: string; answer: string }[];
  unanswered: { id: string; ids: string[]; question: string }[];
  packageBalance: boolean;
  crm: boolean;
  paymentsReady: boolean;
  /** Without a mark yet, past and ahead. */
  visits: VisitOption[];
  waitlist: Titled[];
  talks: TalkOption[];
  /** Still open. */
  charges: Titled[];
  /** Read only for the templates that ask for a person; empty in the others. */
  clients: ClientOption[];
}
export interface TemplateCard {
  changes: ProposedChange[];
  notes: string[];
}

const BASE = '/api/config-by-text';
const OPTIONS = `${BASE}/options`;
const CLIENTS = '/api/customers/returning';
const NOBODY: { clients: ClientOption[] } = { clients: [] };

/** Read again on every opening: a screen may have changed something since. */
export const useChatOptions = (withClients: boolean) =>
  useQuery({
    queryKey: [OPTIONS, withClients],
    queryFn: async (): Promise<ChatOptions> => {
      const [options, { clients }] = await Promise.all([
        api<Omit<ChatOptions, 'clients'>>(OPTIONS),
        withClients ? api<typeof NOBODY>(CLIENTS) : NOBODY,
      ]);
      return { ...options, clients };
    },
    refetchOnMount: 'always',
  });

export const previewChanges = (changes: TypedChange[]) =>
  api<TemplateCard>(`${BASE}/preview`, { method: 'POST', body: { changes } });
