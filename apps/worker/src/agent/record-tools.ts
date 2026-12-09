import { recordToolCall, ToolOutcome, type Db } from '@app/db';
import type { ToolSet } from 'ai';
import * as z from 'zod';

// H-175: one row per tool call (name, outcome, error code) so the self-diagnosis has a failure
// rate. Never the input, the output or an exception message: they can hold what a patient wrote.

const refusal = z.object({ erro: z.string() });

interface Recorded {
  outcome: ToolOutcome;
  errorCode?: string;
}

function outcomeOf(output: unknown): Recorded {
  const refused = refusal.safeParse(output);
  return refused.success
    ? { outcome: ToolOutcome.refused, errorCode: refused.data.erro }
    : { outcome: ToolOutcome.ok };
}

export function recordToolCalls(context: { db: Db; tenantId: string }, tools: ToolSet): ToolSet {
  const save = (tool: string, { outcome, errorCode }: Recorded) =>
    // Recording is best effort: a database hiccup must not change what the assistant answers.
    recordToolCall(context.db, { tenantId: context.tenantId, tool, outcome, errorCode }).catch(
      () => undefined,
    );
  const wrapped = Object.entries(tools).map(([name, one]): [string, ToolSet[string]] => {
    const { execute } = one;
    if (!execute) return [name, one];
    return [
      name,
      {
        ...one,
        execute: async (input: unknown, options: Parameters<typeof execute>[1]) => {
          try {
            const output: unknown = await execute(input, options);
            await save(name, outcomeOf(output));
            return output;
          } catch (error) {
            await save(name, { outcome: ToolOutcome.failed });
            throw error;
          }
        },
      },
    ];
  });
  return Object.fromEntries(wrapped);
}
