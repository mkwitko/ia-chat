import type { Chat, JudgeProvider, ModelResolver } from '@app/ai/lab';
import { APICallError } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { Chaos, takeFault, type ChaosPort } from './chaos.ts';
import * as z from 'zod';

// H-85: record/replay. Every answer from outside (the conversation model, Jev, the simulated
// patient, the judge) is kept in order per channel. Replay hands them back in the same order and
// runs everything else for real (prefilters, validator, tools, database), with no network: a
// call the tape does not have is an error, never a live call.

export const TapeChannel = {
  model: 'model',
  jev: 'jev',
  patient: 'patient',
  judge: 'judge',
} as const;
export type TapeChannel = (typeof TapeChannel)[keyof typeof TapeChannel];

export const TapeMode = { record: 'record', replay: 'replay' } as const;
export type TapeMode = (typeof TapeMode)[keyof typeof TapeMode];

export const tapeDataSchema = z.record(z.enum(TapeChannel), z.array(z.unknown()));
export type TapeData = z.infer<typeof tapeDataSchema>;

const SPEC_V4 = 'v4' as const;
const FAILED = { failed: true } as const;
const failedSchema = z.object({ failed: z.literal(true) });

export class TapeExhaustedError extends Error {}

/** Tape positions when the patient is asked for turn k (k = index + 1): the reducer's cuts. */
export const turnMarkSchema = z.object({ model: z.number(), jev: z.number(), patient: z.number() });
export type TurnMark = z.infer<typeof turnMarkSchema>;

export const markOf = (tape: Tape): TurnMark => ({
  model: tape.position(TapeChannel.model),
  jev: tape.position(TapeChannel.jev),
  patient: tape.position(TapeChannel.patient),
});

export interface Tape {
  mode: TapeMode;
  data: TapeData;
  put(channel: TapeChannel, value: unknown): void;
  take(channel: TapeChannel): unknown;
  /** Answers used so far on a channel (recorded, or taken back in replay). */
  position(channel: TapeChannel): number;
  /** Replay asked past the end of the tape: the conversation ran longer than recorded. */
  ended(): boolean;
}

export function createTape(mode: TapeMode, recorded?: TapeData): Tape {
  const data: TapeData = recorded ?? { model: [], jev: [], patient: [], judge: [] };
  const cursor = new Map<TapeChannel, number>();
  let ended = false;
  return {
    mode,
    data,
    put: (channel, value) => {
      data[channel].push(value);
    },
    take: (channel) => {
      const index = cursor.get(channel) ?? 0;
      cursor.set(channel, index + 1);
      if (index >= data[channel].length) {
        ended = true;
        throw new TapeExhaustedError(`tape has no ${channel} answer #${String(index + 1)}`);
      }
      return data[channel][index];
    },
    position: (channel) =>
      mode === TapeMode.replay ? (cursor.get(channel) ?? 0) : data[channel].length,
    ended: () => ended,
  };
}

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;
type CallOptions = Parameters<MockLanguageModelV4['doGenerate']>[0];

const REASONING = 'reasoning';

/** Only what the SDK needs back: no request or response bodies, no (encrypted) reasoning. */
function keep(result: GenerateResult): GenerateResult {
  const { content, finishReason, usage } = result;
  const said = content.filter((part) => part.type !== REASONING);
  return { content: said, finishReason, usage, warnings: [] };
}

type ModelRef = Parameters<ModelResolver['language']>[0];
const PROVIDER_URL = 'lab://provider';
const SERVICE_UNAVAILABLE = 503;

type LiveModel = ReturnType<ModelResolver['language']>;
type V4Model = Extract<LiveModel, { specificationVersion: typeof SPEC_V4 }>;

const isV4 = (model: LiveModel | undefined): model is V4Model =>
  model instanceof Object && model.specificationVersion === SPEC_V4;

/** A 503 from the provider: the gateway's fallback route takes over (provider_error). */
const providerError = () =>
  new APICallError({
    message: 'lab: injected provider error',
    url: PROVIDER_URL,
    requestBodyValues: {},
    statusCode: SERVICE_UNAVAILABLE,
    isRetryable: true,
  });

/** The models of a route, answered by the tape (replay) or by `live` and written down (record). */
export function tapedResolver(tape: Tape, live?: ModelResolver, port?: ChaosPort): ModelResolver {
  const answer = async (ref: ModelRef, options: CallOptions): Promise<GenerateResult> => {
    await port?.beforeModel();
    if (tape.mode === TapeMode.replay) {
      const taped = tape.take(TapeChannel.model);
      if (!failedSchema.safeParse(taped).success) return taped as GenerateResult;
      if (port) takeFault(port, Chaos.providerError);
      throw providerError();
    }
    if (port && takeFault(port, Chaos.providerError)) {
      tape.put(TapeChannel.model, FAILED);
      throw providerError();
    }
    const model = live?.language(ref);
    if (!isV4(model)) throw new Error(`lab: ${ref.model} is not a v4 language model`);
    const result = keep(await model.doGenerate(options));
    tape.put(TapeChannel.model, result);
    return result;
  };
  return {
    language: (ref) =>
      new MockLanguageModelV4({
        provider: ref.provider,
        modelId: ref.model,
        doGenerate: (options: CallOptions) => answer(ref, options),
      }),
    transcription: () => {
      throw new Error('lab: audio is simulated as text, no transcription');
    },
  };
}

/** Jev through the tape; a failed or slow call is recorded as a failure and replayed as one. */
export function tapedJudge(tape: Tape, live: JudgeProvider): JudgeProvider {
  return {
    ask: async (request, signal) => {
      if (tape.mode === TapeMode.replay) {
        const answer = tape.take(TapeChannel.jev);
        if (failedSchema.safeParse(answer).success) throw new Error('jev failed (recorded)');
        return answer as Awaited<ReturnType<JudgeProvider['ask']>>;
      }
      // The slot is taken now: a late answer (past the 2 s the turn waits) stays a failure.
      const slot = tape.data.jev.push(FAILED) - 1;
      const answer = await live.ask(request, signal);
      if (!signal.aborted) tape.data.jev[slot] = answer;
      return answer;
    },
  };
}

/** A free-tier chat (patient or judge) through the tape. */
export function tapedChat(tape: Tape, channel: TapeChannel, live?: Chat): Chat {
  return async (request) => {
    if (tape.mode === TapeMode.replay) return tape.take(channel) as Awaited<ReturnType<Chat>>;
    if (!live) throw new Error(`lab: no live ${channel} chat`);
    const reply = await live(request);
    tape.put(channel, reply);
    return reply;
  };
}
