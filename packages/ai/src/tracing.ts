import { LangfuseSpanProcessor } from '@langfuse/otel';
import { LangfuseVercelAiSdkIntegration } from '@langfuse/vercel-ai-sdk';
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { registerTelemetry } from 'ai';
import type { AiEnv } from './env.ts';
import { contentStrippingProcessor } from './trace-masking.ts';

export interface Tracing {
  /** Flushes pending spans; call before the process exits. */
  shutdown(): Promise<void>;
}

/**
 * Sends every AI call to Langfuse without content (spec 04, RN-24): no message, prompt, completion or tool payload. Call once at
 * startup, before any model call. Returns null (tracing off) when the keys are empty.
 */
export function startTracing(env: AiEnv, environment: string): Tracing | null {
  const { LANGFUSE_PUBLIC_KEY: publicKey, LANGFUSE_SECRET_KEY: secretKey } = env;
  if (!publicKey || !secretKey) return null;
  const processor = new LangfuseSpanProcessor({
    publicKey,
    secretKey,
    ...(env.LANGFUSE_BASE_URL ? { baseUrl: env.LANGFUSE_BASE_URL } : {}),
    environment,
  });
  const provider = new NodeTracerProvider({
    // Order matters: strip content attributes before Langfuse exports the span.
    spanProcessors: [contentStrippingProcessor, processor],
  });
  provider.register();
  registerTelemetry(new LangfuseVercelAiSdkIntegration());
  return { shutdown: () => provider.shutdown() };
}
