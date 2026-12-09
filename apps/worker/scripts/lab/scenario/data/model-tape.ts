// H-139: hand-written conversation model answers for scenario tapes (the AI SDK's v4 result
// shape the tape replays). Synthetic only.

const usage = {
  inputTokens: { total: 900, noCache: 900, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 30, text: 30, reasoning: 0 },
};

/** The model's final text of a turn. */
export const say = (text: string) => ({
  content: [{ type: 'text', text }],
  finishReason: { unified: 'stop', raw: 'stop' },
  usage,
  warnings: [],
});

/** One tool call; the id is the tool's name, unique within a turn's calls. */
export const use = (toolName: string, input: object) => ({
  content: [
    { type: 'tool-call', toolCallId: `call-${toolName}`, toolName, input: JSON.stringify(input) },
  ],
  finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
  usage,
  warnings: [],
});

/** A tape with only model answers: the patient is the scenario's, Jev and the judge are off. */
export const modelTape = (...model: object[]) => ({ model, jev: [], patient: [], judge: [] });
