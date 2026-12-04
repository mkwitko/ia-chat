import { describe, expect, it } from 'vitest';
import { NO_CONTENT, contentStrippingProcessor } from './trace-masking.ts';

const PATIENT_TEXT = 'Estou com dor nas costas há uma semana';

describe('content stripping (RN-24)', () => {
  it('drops message, prompt, completion, state and tool payload attributes, keeps the rest', () => {
    const kept = {
      'gen_ai.request.model': 'modelo-ficticio',
      'gen_ai.usage.input_tokens': 48,
      'gen_ai.usage.output_tokens': 12,
      'ai.toolCall.name': 'buscar_horarios',
      'ai.telemetry.functionId': 'conversation',
      'langfuse.session.id': 'conv-1',
      'langfuse.observation.metadata.tenantId': 'tenant-1',
    };
    const span = {
      attributes: {
        ...kept,
        'gen_ai.input.messages': `[{"content":"${PATIENT_TEXT}"}]`,
        'gen_ai.output.messages': PATIENT_TEXT,
        'gen_ai.system_instructions': PATIENT_TEXT,
        'ai.prompt': PATIENT_TEXT,
        'ai.prompt.messages': PATIENT_TEXT,
        'ai.response.text': PATIENT_TEXT,
        'ai.response.toolCalls': PATIENT_TEXT,
        'ai.toolCall.args': PATIENT_TEXT,
        'ai.toolCall.result': PATIENT_TEXT,
        'langfuse.observation.input': PATIENT_TEXT,
        'langfuse.observation.output': PATIENT_TEXT,
        'langfuse.trace.input': PATIENT_TEXT,
      },
    };
    contentStrippingProcessor.onEnd(span as never);
    expect(span.attributes).toEqual(kept);
    expect(JSON.stringify(span.attributes)).not.toContain(PATIENT_TEXT);
  });

  it('turns off input and output recording at the source', () => {
    expect(NO_CONTENT).toEqual({ recordInputs: false, recordOutputs: false });
  });
});
