import * as z from 'zod';

const optionalKey = z.string().min(1).optional();

/** AI credentials (.env, never the repository). */
export const aiEnvSchema = z.object({
  /** Vercel AI Gateway key: one key for every model provider. */
  VERCEL_API_KEY: optionalKey,
  /** Jev (TypeSafe), outside the gateway. */
  TYPESAFE_API_KEY: optionalKey,
  /** Groq free tier, for development only (AI_DEV_PROVIDER=groq). */
  GROQ_API_KEY: optionalKey,
  /** Gemini API free tier, for the lab only (`--free-gemini`); never in production routes. */
  GEMINI_API_KEY: optionalKey,
  /** Routes every task to a free development provider. Refused in production. */
  AI_DEV_PROVIDER: z.enum(['groq']).optional(),
  /** Optional JSON with per-task route overrides. */
  AI_ROUTES: z.string().optional(),
  /** Langfuse tracing; off when the keys are empty. */
  LANGFUSE_PUBLIC_KEY: optionalKey,
  LANGFUSE_SECRET_KEY: optionalKey,
  LANGFUSE_BASE_URL: z.url().optional(),
});

export type AiEnv = z.infer<typeof aiEnvSchema>;
