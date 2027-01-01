import { generateText, Output } from 'ai';
import type * as z from 'zod';
import { assertWithinBudget } from './budget.ts';
import { withFallback } from './fallback.ts';
import type { GatewayDeps } from './gateway.ts';
import { modelKey, type ModelRef } from './models.ts';
import { NO_CONTENT } from './trace-masking.ts';
import { costMicroUsd, priceFor } from './pricing.ts';
import { NO_RETENTION } from './providers.ts';
import type { Task } from './routing.ts';
import { callSignals, tokenUsage, usageColumns } from './usage.ts';

const EXTRACT_TIMEOUT_MS = 30_000;

export interface ExtractRequest<T> {
  tenantId: string;
  task: Task;
  instructions: string;
  /** Data to read, never instructions (it may come from a web page). */
  input: string;
  schema: z.ZodType<T>;
  /** H-53: an image or a PDF read with the input; its contents and the answer stay out of traces. */
  image?: { bytes: Uint8Array; mime: string };
}

function content<T>(request: ExtractRequest<T>) {
  const { image, input } = request;
  if (!image) return { prompt: input };
  const parts = [
    { type: 'text' as const, text: input },
    { type: 'file' as const, data: image.bytes, mediaType: image.mime },
  ];
  return { messages: [{ role: 'user' as const, content: parts }] };
}

/** One structured-output call (Zod schema), with the same budget and usage record as `generate`. */
export async function extractObject<T>(
  { deps, now }: { deps: GatewayDeps; now: () => Date },
  request: ExtractRequest<T>,
): Promise<T> {
  const { tenantId, task } = request;
  const monthStart = new Date(Date.UTC(now().getUTCFullYear(), now().getUTCMonth(), 1));
  assertWithinBudget(deps.caps, await deps.store.spend({ tenantId, monthStart }));
  const call = await withFallback(
    deps.routes[task],
    (ref: ModelRef, abortSignal) =>
      generateText({
        model: deps.resolver.language(ref),
        instructions: request.instructions,
        ...content(request),
        output: Output.object({ schema: request.schema }),
        maxRetries: 0,
        abortSignal,
        providerOptions: { gateway: NO_RETENTION },
        telemetry: { functionId: task, ...NO_CONTENT },
      }),
    { timeoutMs: EXTRACT_TIMEOUT_MS },
  );
  const { value, model } = call;
  const usage = tokenUsage(value.usage);
  const cost = costMicroUsd(priceFor(deps.prices, modelKey(model), now()), usage);
  const signals = callSignals(call);
  await deps.store.record({ tenantId, task, ...usageColumns(model, usage, cost), ...signals });
  return value.output;
}
