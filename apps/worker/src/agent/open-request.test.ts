import type { AiGateway } from '@app/ai';
import { describe, expect, it, vi } from 'vitest';
import { openRequestJudge, openRequestState } from './open-request.ts';
import type { Said } from './turn-text.ts';

const line = (text: string, who: Partial<Said> = {}): Said => ({
  patient: false,
  professional: false,
  button: false,
  text,
  createdAt: new Date(),
  ...who,
});
const SCOPE = { tenantId: 't', conversationId: 'c' };
const judgeWith = (judge: () => Promise<unknown>) =>
  openRequestJudge({ gateway: { judge } as unknown as AiGateway, scope: SCOPE });
const noul = (probability: number) => ({ open: { kind: 'noul', probability } });

describe('open request after a booking (H-295)', () => {
  it('tells Jev who said each line', () => {
    const said = [line('Oi', { patient: true }), line('Olá'), line('Opa', { professional: true })];
    expect(openRequestState(said).conversa).toEqual([
      'cliente: Oi',
      'assistente: Olá',
      'profissional: Opa',
    ]);
  });

  it('is open from the threshold up, and asked once per turn', async () => {
    const judge = vi.fn(() => Promise.resolve(noul(0.31)));
    const open = judgeWith(judge);
    expect([await open([]), await open([])]).toEqual([true, true]);
    expect(judge).toHaveBeenCalledTimes(1);
    expect(await judgeWith(() => Promise.resolve(noul(0.29)))([])).toBe(false);
  });

  it('leaves the word rules to decide when Jev is slow or down', async () => {
    expect(await judgeWith(() => Promise.resolve({ open: null }))([])).toBeNull();
    expect(await judgeWith(() => Promise.reject(new Error('down')))([])).toBeNull();
  });
});
