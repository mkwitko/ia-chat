import { UNANSWERED_DONE } from '@app/ai';
import { describe, expect, it } from 'vitest';
import { HANDOFF_DONE, unansweredTool, type ToolEffects } from './shared-tools.ts';

// H-79: a question with no answer is recorded and the conversation goes to the professional.

describe('registrar_duvida_sem_resposta (H-79)', () => {
  it('records the question and marks the handoff', async () => {
    const effects: ToolEffects = { handoff: false };
    const recorded: string[] = [];
    const tool = unansweredTool((question) => {
      recorded.push(question);
      return Promise.resolve();
    }, effects);
    const output = await tool.execute(
      { pergunta: 'tem estacionamento?' },
      { toolCallId: 't1', messages: [], context: {} },
    );
    expect(recorded).toEqual(['tem estacionamento?']);
    expect(effects.handoff).toBe(true);
    expect(output).toEqual(UNANSWERED_DONE);
  });
});

// Lab batch 2 (H-88): after a handoff the reply asked the triage question, and a handoff mid
// booking dropped the slot the person had already chosen.
describe('what a handoff tells the model', () => {
  it('stops the questions and books a chosen slot first', () => {
    for (const efeito of [HANDOFF_DONE.efeito, UNANSWERED_DONE.efeito])
      expect(efeito).toContain('Não faça mais perguntas nesta resposta, nem a da triagem');
    expect(HANDOFF_DONE.efeito).toContain('chame agendar antes de responder');
  });
});
