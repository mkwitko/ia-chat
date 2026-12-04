import type { ReadableSpan, SpanProcessor } from '@opentelemetry/sdk-trace-node';

/** Spec 04, RN-24: no message text, prompt, completion or tool payload goes to Langfuse. */
export const NO_CONTENT = { recordInputs: false, recordOutputs: false } as const;

// Attribute prefixes that carry content. Names, tokens, model, latency and ids are kept.
const CONTENT_PREFIXES = [
  'gen_ai.input',
  'gen_ai.output',
  'gen_ai.system_instructions',
  'gen_ai.prompt',
  'gen_ai.completion',
  'gen_ai.tool.call.arguments',
  'gen_ai.tool.call.result',
  'ai.prompt',
  'ai.response.text',
  'ai.response.object',
  'ai.response.toolCalls',
  'ai.response.reasoning',
  'ai.toolCall.args',
  'ai.toolCall.result',
  'langfuse.observation.input',
  'langfuse.observation.output',
  'langfuse.trace.input',
  'langfuse.trace.output',
] as const;

/**
 * Defense in depth behind `NO_CONTENT`: drops every content attribute from a span before
 * the Langfuse processor (which must come after this one) exports it. In place, like the
 * Langfuse processor does for its own attributes.
 */
export const contentStrippingProcessor: SpanProcessor = {
  onStart: () => undefined,
  onEnd(span: ReadableSpan) {
    const attributes = span.attributes as Record<string, unknown>;
    for (const key of Object.keys(attributes)) {
      if (CONTENT_PREFIXES.some((prefix) => key.startsWith(prefix)))
        Reflect.deleteProperty(attributes, key);
    }
  },
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve(),
};
