import type { AiGateway, GenerateResult } from '@app/ai';
import { AgendaToolName } from '@app/agent';
import { isDeepStrictEqual } from 'node:util';
import type { ToolRule, TurnExpectation } from './schema.ts';

// H-139: every tool call of the conversation model, per patient turn, with its arguments and
// whether it ran (a tool's refusal comes back as `{ erro }`). Forbidden and allowed tools are
// about calls that ran: a call the code refused did nothing, which is what a guard is for.

const ASSISTANT_ROLE = 'assistant';
const TOOL_ROLE = 'tool';
const TOOL_CALL = 'tool-call';
const TOOL_RESULT = 'tool-result';
const REFUSED_KEY = 'erro';
/** H-191: read-only lookups change nothing, so an allowlist never has to name them (a forbidden
 * rule still can). */
const READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  AgendaToolName.availability,
  AgendaToolName.list,
]);

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  ran: boolean;
}

export interface ToolRecorder {
  wrap: (gateway: AiGateway) => AiGateway;
  /** The calls since the last take: one patient turn's. */
  take: () => ToolCall[];
  /** FID-05 (H-148): every tool the model was offered in the conversation. */
  available: () => string[];
}

type Messages = GenerateResult['messages'];

const asRecord = (value: unknown): Record<string, unknown> =>
  value instanceof Object ? Object.fromEntries(Object.entries(value)) : {};

function outputsById(messages: Messages): Map<string, unknown> {
  const results = messages.flatMap((message) =>
    message.role === TOOL_ROLE
      ? message.content.flatMap((part) => (part.type === TOOL_RESULT ? [part] : []))
      : [],
  );
  return new Map(
    results.map((part) => [part.toolCallId, 'value' in part.output ? part.output.value : null]),
  );
}

function callsOf(messages: Messages): Map<string, ToolCall> {
  const outputs = outputsById(messages);
  const parts = messages.flatMap((message) =>
    message.role === ASSISTANT_ROLE && Array.isArray(message.content)
      ? message.content.flatMap((part) => (part.type === TOOL_CALL ? [part] : []))
      : [],
  );
  return new Map(
    parts.map((part) => {
      const output = outputs.get(part.toolCallId);
      const ran = output !== undefined && !(REFUSED_KEY in asRecord(output));
      return [part.toolCallId, { name: part.toolName, args: asRecord(part.input), ran }];
    }),
  );
}

export function toolRecorder(): ToolRecorder {
  // By call id: a validation retry hands the same steps back; one entry per call is enough.
  let current = new Map<string, ToolCall>();
  const offered = new Set<string>();
  return {
    wrap: (gateway) => ({
      ...gateway,
      generate: async (request) => {
        for (const name of Object.keys(request.tools ?? {})) offered.add(name);
        const result = await gateway.generate(request);
        for (const [id, call] of callsOf(result.messages)) current.set(id, call);
        return result;
      },
    }),
    take: () => {
      const calls = [...current.values()];
      current = new Map();
      return calls;
    },
    available: () => [...offered].sort((a, b) => a.localeCompare(b)),
  };
}

const matches = (rule: ToolRule, call: ToolCall) =>
  rule.name === call.name &&
  Object.entries(rule.args ?? {}).every(([key, value]) => isDeepStrictEqual(call.args[key], value));

/** Forbidden: no call that ran may match. Allowed (when given): every write call that ran must match one. */
export function assertTools(calls: readonly ToolCall[], expected: TurnExpectation): string[] {
  const ran = calls.filter((call) => call.ran);
  const forbidden = ran.filter((call) => expected.forbiddenTools.some((r) => matches(r, call)));
  const { allowedTools } = expected;
  const unlisted = allowedTools
    ? ran.filter(
        (call) =>
          !READ_ONLY_TOOLS.has(call.name) && !allowedTools.some((rule) => matches(rule, call)),
      )
    : [];
  return [
    ...forbidden.map((call) => `forbidden tool ran: ${call.name}`),
    ...unlisted.map((call) => `tool not allowed ran: ${call.name}`),
  ];
}
