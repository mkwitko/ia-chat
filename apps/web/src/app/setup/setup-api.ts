import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Mirrors apps/api/src/setup/*; the web does not import server code.

export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  visibleToPatient: boolean;
  /** H-104: invite the client back this many days after the last visit; null = off. */
  returnAfterDays?: number | null;
  /** H-80: short logistics the assistant quotes; null = not filled. */
  whatToBring?: string | null;
  preparation?: string | null;
  attire?: string | null;
  /** Null falls back to the clinic-wide policy (Meu consultório). */
  cancellationPolicy?: string | null;
}
export type ServiceInput = Omit<Service, 'id'>;
export interface ServicesView {
  pricesForbidden: boolean;
  services: Service[];
}

export interface Location {
  address: string;
  arrivalInstructions: string | null;
}

export interface KnowledgeItem {
  id: string;
  question: string;
  answer: string;
}
/** The same question asked more than once, folded into one card. */
export interface Unanswered {
  ids: string[];
  question: string;
  count: number;
  lastAskedAt: string;
}
export interface KnowledgeView {
  items: KnowledgeItem[];
  unanswered: Unanswered[];
}
export interface KnowledgeInput {
  question: string;
  answer: string;
}

export const Formality = { formal: 'formal', informal: 'informal' } as const;
export type Formality = (typeof Formality)[keyof typeof Formality];
export const EmojiUse = { never: 'never', sometimes: 'sometimes', often: 'often' } as const;
export type EmojiUse = (typeof EmojiUse)[keyof typeof EmojiUse];
/** H-70: same keys as core `ReplyLength`, `SignatureMode`, `OutsideHours`, `BookingInvite`. */
export const ReplyLength = { short: 'short', explained: 'explained' } as const;
export const SignatureMode = { none: 'none', name: 'name' } as const;
export const OutsideHours = { normal: 'normal', nextBusinessDay: 'next_business_day' } as const;
export const BookingInvite = { proactive: 'proactive', onRequest: 'on_request' } as const;
type Value<T> = T[keyof T];

export interface ToneStyle {
  formality: Formality;
  emoji: EmojiUse;
  greeting: string;
  farewell: string;
}
export interface ToneAnswers extends ToneStyle {
  length: Value<typeof ReplyLength>;
  expressions: string[];
  neverWords: string[];
  signature: Value<typeof SignatureMode>;
  signatureName: string;
  outsideHours: Value<typeof OutsideHours>;
  bookingInvite: Value<typeof BookingInvite>;
}
export interface Tone {
  professionalName: string;
  answers: ToneAnswers;
  examples: string[];
}

const Method = { post: 'POST', put: 'PUT', delete: 'DELETE' } as const;
const Path = {
  services: '/api/services',
  location: '/api/location',
  knowledge: '/api/knowledge',
  tone: '/api/tone',
} as const;

export const useServices = () =>
  useQuery({ queryKey: [Path.services], queryFn: () => api<ServicesView>(Path.services) });
export const useLocation = () =>
  useQuery({
    queryKey: [Path.location],
    queryFn: () => api<{ location: Location | null }>(Path.location),
  });
export const useKnowledge = () =>
  useQuery({ queryKey: [Path.knowledge], queryFn: () => api<KnowledgeView>(Path.knowledge) });
export const useTone = () =>
  useQuery({ queryKey: [Path.tone], queryFn: () => api<Tone>(Path.tone) });

/** One mutation per resource; the list it touches is reloaded after. */
function useWrite<T>(base: string, call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => client.invalidateQueries({ queryKey: [base] }),
  });
}

export interface WithId<T> {
  id: string;
  body: T;
}

export const useCreateService = () =>
  useWrite(Path.services, (body: ServiceInput) =>
    api(Path.services, { method: Method.post, body }),
  );
export const useUpdateService = () =>
  useWrite(Path.services, ({ id, body }: WithId<ServiceInput>) =>
    api(`${Path.services}/${id}`, { method: Method.put, body }),
  );
export const useArchiveService = () =>
  useWrite(Path.services, (id: string) => api(`${Path.services}/${id}`, { method: Method.delete }));
export const useSaveLocation = () =>
  useWrite(Path.location, (body: Location) => api(Path.location, { method: Method.put, body }));
/** H-78: a draft from the owner's material carries the source it came from. */
export const useCreateKnowledge = () =>
  useWrite(Path.knowledge, (body: KnowledgeInput & { documentId?: string }) =>
    api(Path.knowledge, { method: Method.post, body }),
  );
export const useUpdateKnowledge = () =>
  useWrite(Path.knowledge, ({ id, body }: WithId<KnowledgeInput>) =>
    api(`${Path.knowledge}/${id}`, { method: Method.put, body }),
  );
export const useApproveUnanswered = () =>
  useWrite(Path.knowledge, (body: KnowledgeInput & { ids: string[] }) =>
    api(`${Path.knowledge}/unanswered/approve`, { method: Method.post, body }),
  );
export const useDismissUnanswered = () =>
  useWrite(Path.knowledge, (ids: string[]) =>
    api(`${Path.knowledge}/unanswered/dismiss`, { method: Method.post, body: { ids } }),
  );
export const useSuggestAnswer = () =>
  useMutation({
    mutationFn: (question: string) =>
      api<{ suggestion: string }>(`${Path.knowledge}/unanswered/suggest`, {
        method: Method.post,
        body: { question },
      }),
  });
/** H-77, "Gerar perguntas": drafts only, behind a click; each one is added through the form. */
export const useGenerateQuestions = () =>
  useMutation({
    mutationFn: () =>
      api<{ items: KnowledgeInput[] }>(`${Path.knowledge}/generate`, {
        method: Method.post,
        body: {},
      }),
  });
export const useArchiveKnowledge = () =>
  useWrite(Path.knowledge, (id: string) =>
    api(`${Path.knowledge}/${id}`, { method: Method.delete }),
  );
export const useSaveTone = () =>
  useWrite(Path.tone, (body: Tone) => api(Path.tone, { method: Method.put, body }));

/** "Sugerir com IA" for the tone: a proposal only; nothing is saved until the form is saved. */
export const useSuggestTone = () =>
  useMutation({
    mutationFn: () =>
      api<{ answers: ToneStyle | null }>('/api/whatsapp/history-import/tone-suggestion', {
        method: Method.post,
        body: {},
      }),
  });
