import { UNANSWERED_DONE } from '@app/ai';
import { HandoffReason } from '@app/db';
import { describe, expect, it } from 'vitest';
import {
  handoffTool,
  HANDOFF_AFTER_CANCEL_ASK,
  HANDOFF_DONE,
  HANDOFF_HEALTH_RECHECK,
  HANDOFF_NO_REASON,
  unansweredTool,
  type ToolEffects,
} from './shared-tools.ts';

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

// H-164: live run of 09/12, "quero cancelar" ended in a handoff 1 of 3 times.
describe('transferir_para_humano after a refused cancel (H-164)', () => {
  const call = (effects: ToolEffects) =>
    handoffTool(effects).execute(
      { motivo: 'cancelamento' },
      { toolCallId: 't1', messages: [], context: {} },
    );

  it('refuses while the cancellation waits for its confirmation', async () => {
    const effects: ToolEffects = { handoff: false, cancelNeedsConfirmation: true };
    expect(await call(effects)).toEqual(HANDOFF_AFTER_CANCEL_ASK);
    expect(effects.handoff).toBe(false);
  });

  it('still hands off otherwise', async () => {
    const effects: ToolEffects = { handoff: false };
    expect(await call(effects)).toEqual(HANDOFF_DONE);
    expect(effects.handoff).toBe(true);
  });

  it('keeps the category, and "other" when the model gave none (H-306)', async () => {
    const effects: ToolEffects = { handoff: false };
    await call(effects);
    expect(effects.handoffReason).toBe(HandoffReason.other);
    await handoffTool(effects).execute(
      { motivo: 'avisou que pagou', categoria: 'pagamento' },
      { toolCallId: 't2', messages: [], context: {} },
    );
    expect(effects.handoffReason).toBe(HandoffReason.payment);
  });
});

// H-307: a complaint with a request for a time is not a handoff; an insisted one still is.
describe('transferir_para_humano over health (H-307)', () => {
  it('sends it back once and lets the second call through', async () => {
    const effects: ToolEffects = { handoff: false };
    const call = () =>
      handoffTool(effects).execute(
        { motivo: 'dor nas costas', categoria: 'saude' },
        { toolCallId: 't1', messages: [], context: {} },
      );
    expect(await call()).toEqual(HANDOFF_HEALTH_RECHECK);
    expect(effects.handoff).toBe(false);
    expect(await call()).toEqual(HANDOFF_DONE);
    expect(effects.handoffReason).toBe(HandoffReason.health);
  });
});

// H-191: live run 11/12, a handoff with the reason "Não aplicável" followed by a normal reply.
describe('transferir_para_humano with a placeholder reason (H-191)', () => {
  it('refuses it and hands nothing off', async () => {
    for (const motivo of ['Não aplicável', 'n/a', 'nenhum']) {
      const effects: ToolEffects = { handoff: false };
      const output = await handoffTool(effects).execute(
        { motivo },
        { toolCallId: 't1', messages: [], context: {} },
      );
      expect(output, motivo).toEqual(HANDOFF_NO_REASON);
      expect(effects.handoff).toBe(false);
    }
  });
});
