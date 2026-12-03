import { describe, expect, it } from 'vitest';
import { createAgenda } from '../../eval/agenda.ts';
import { evalTools, ToolName, type ToolState } from '../../eval/tools.ts';
import { PLATFORM_RULES, UNANSWERED_DONE, UNANSWERED_TOOL_TEXT } from './rules.ts';

// H-79, honest "não sei": the rule tells the model not to guess, and the tool result tells it
// what really happened (recorded and handed to the professional), so the reply can say so.

type Execute = (input: object, options: object) => Promise<unknown>;

describe('honest "não sei" (H-79)', () => {
  it('the platform rule forbids guessing and points at the tool that hands off', () => {
    expect(PLATFORM_RULES).toContain('não adivinhe');
    expect(PLATFORM_RULES).toContain(ToolName.unanswered);
    expect(PLATFORM_RULES).toContain('passa a conversa para o profissional');
  });

  it('the tool result says the professional will confirm, with no deadline', () => {
    expect(UNANSWERED_DONE.efeito).toContain('confirmar');
    expect(UNANSWERED_DONE.efeito).toContain('não arrisque resposta nem prometa prazo');
    expect(UNANSWERED_TOOL_TEXT).toContain('passa a conversa para ele');
  });

  it('the eval battery tool answers like the real one', async () => {
    const state: ToolState = {
      agenda: createAgenda(),
      log: [],
      offered: new Map(),
      contactName: undefined,
    };
    const execute = evalTools(state, 1)[ToolName.unanswered]?.execute as Execute | undefined;
    const output: unknown = await execute?.(
      { pergunta: 'tem estacionamento?' },
      { toolCallId: 't1', messages: [], context: {} },
    );
    expect(output).toEqual(UNANSWERED_DONE);
    expect(state.log.map((call) => call.name)).toEqual([ToolName.unanswered]);
  });
});
