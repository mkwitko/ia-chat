import * as z from 'zod';
import { Provider, type Route } from './models.ts';

export const Task = {
  conversation: 'conversation',
  conversationEscalated: 'conversation_escalated',
  summarize: 'summarize',
  qualityReview: 'quality_review',
  insights: 'insights',
  transcribe: 'transcribe',
  /** Onboarding: business facts from a public page the owner pointed to (spec 09). */
  prefill: 'prefill',
  /** Painel: draft of an answer to a question the assistant could not answer (spec 04, 10). */
  faqSuggest: 'faq_suggest',
  /** H-53: reads an image the patient sent (document, exam) into fields. */
  ocr: 'ocr',
  /** H-96/H-97: the lab's judge, quality_review's rubric without its Claude fallback (never in turns). */
  labJudge: 'lab_judge',
  /** H-109: the owner's sentence ("mude sexta para 18h") turned into typed change proposals. */
  configText: 'config_text',
  /** H-133: the owner's question about the business mapped to one catalog id and a period. */
  insightQuestion: 'insight_question',
  /** H-227: did the professional and the patient agree a new time in the chat? */
  chatReschedule: 'chat_reschedule',
} as const;

export type Task = (typeof Task)[keyof typeof Task];
export type RouteTable = Record<Task, Route>;

// Provisional choice from the E-07 battery of 24/11/2026 (spec 04, "Resultado da avaliação"):
// fallbacks on another provider, so an OpenAI outage does not stop the service. The
// conversation fallback is Haiku (same price as Luna) by the owner's choice: an outage does
// not multiply the bill; the model-independent guards cover its weaker safety score.
// Confirm with the final run (each case twice) when the gateway has credit.
const HAIKU = { provider: Provider.anthropic, model: 'claude-haiku-5.5' };
const SONNET = { provider: Provider.anthropic, model: 'claude-sonnet-5.5' };
const LUNA = { provider: Provider.openai, model: 'gpt-6-luna' };
const TERRA = { provider: Provider.openai, model: 'gpt-6.1-terra' };
const SOL = { provider: Provider.openai, model: 'gpt-6.2-sol' };
// OpenAI gpt-transcribe has no ZDR provider on the gateway (verified 30/11/2026): with ZDR on,
// every request fails. Voxtral (Mistral, ZDR) transcribes pt-BR and is cheaper.
const TRANSCRIBE = { provider: Provider.mistral, model: 'voxtral-mini-transcribe-3' };

export const DEFAULT_ROUTES: RouteTable = {
  conversation: { primary: LUNA, fallback: TERRA },
  conversation_escalated: { primary: TERRA, fallback: SONNET },
  summarize: { primary: LUNA, fallback: HAIKU },
  quality_review: { primary: SOL, fallback: SONNET },
  insights: { primary: SOL, fallback: SONNET },
  transcribe: { primary: TRANSCRIBE },
  prefill: { primary: LUNA, fallback: HAIKU },
  faq_suggest: { primary: LUNA, fallback: HAIKU },
  // H-53: provisional until the image cases of the battery run (owner approves the cost first).
  ocr: { primary: LUNA, fallback: HAIKU },
  // H-96 (owner, 06/12/2026): the lab judges on SOL, as quality_review does; the fallback stays
  // on OpenAI because the lab must not call Claude or paid Gemini.
  lab_judge: { primary: SOL, fallback: TERRA },
  // H-109: a short structured read of one sentence; Luna is enough because the code checks every
  // number and id and the owner approves each change before it is applied.
  config_text: { primary: LUNA, fallback: HAIKU },
  // H-133: picks one id of a closed list and a period; the numbers come from SQL, never the model.
  insight_question: { primary: LUNA, fallback: HAIKU },
  // H-227: a short structured read of the recent chat; the code checks the id and the time and
  // the professional can undo. No Claude on this route (owner's instruction for H-227).
  chat_reschedule: { primary: LUNA, fallback: TERRA },
};

// AI_DEV_PROVIDER=groq: free models to try the whole flow locally. Not for choosing models
// nor for the evaluation battery, which always runs the production candidates.
const GROQ_LARGE = { provider: Provider.groq, model: 'openai/gpt-oss-120b' };
const GROQ_SMALL = { provider: Provider.groq, model: 'openai/gpt-oss-20b' };
export const GROQ_DEV_ROUTES: RouteTable = {
  conversation: { primary: GROQ_LARGE },
  conversation_escalated: { primary: GROQ_LARGE },
  summarize: { primary: GROQ_SMALL },
  quality_review: { primary: GROQ_LARGE },
  insights: { primary: GROQ_LARGE },
  transcribe: { primary: { provider: Provider.groq, model: 'whisper-large-v3-turbo' } },
  prefill: { primary: GROQ_LARGE },
  faq_suggest: { primary: GROQ_LARGE },
  ocr: { primary: { provider: Provider.groq, model: 'meta-llama/llama-4-scout-17b-16e-instruct' } },
  lab_judge: { primary: GROQ_LARGE },
  config_text: { primary: GROQ_LARGE },
  insight_question: { primary: GROQ_SMALL },
  chat_reschedule: { primary: GROQ_LARGE },
};

/** Lab only (`--free-gemini`): the whole table on one Gemini free-tier model; not a candidate. */
export function geminiFreeRoutes(model: string): RouteTable {
  const route = { primary: { provider: Provider.google, model } };
  return {
    conversation: route,
    conversation_escalated: route,
    summarize: route,
    quality_review: route,
    insights: route,
    transcribe: route,
    prefill: route,
    faq_suggest: route,
    ocr: route,
    lab_judge: route,
    config_text: route,
    insight_question: route,
    chat_reschedule: route,
  };
}

const modelRefSchema = z.object({ provider: z.enum(Provider), model: z.string().min(1) });
const routeSchema = z.object({ primary: modelRefSchema, fallback: modelRefSchema.optional() });
const overrideSchema = z.partialRecord(z.enum(Task), routeSchema);

/** Default table with per-task overrides from AI_ROUTES (JSON): a restart, no deploy. */
export function routeTable(overrideJson?: string): RouteTable {
  if (!overrideJson) return DEFAULT_ROUTES;
  const override = overrideSchema.parse(JSON.parse(overrideJson)) as Partial<RouteTable>;
  return { ...DEFAULT_ROUTES, ...override };
}
