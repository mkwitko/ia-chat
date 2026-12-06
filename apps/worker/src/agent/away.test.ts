import { Identity } from '@app/ai';
import { AgentCopy } from '@app/agent';
import { describe, expect, it } from 'vitest';
import { awayReply, type AgentInput } from './context.ts';

// H-95: with autonomy off the away notice goes once until someone answers (caos-autonomy_off).

const profile = {
  identity: Identity.assistant,
  assistantName: 'Lia',
  professionalName: 'Dr. Rafael Exemplo',
};
const away = AgentCopy.away(profile);
const echo = (text: string) => text;
const replyTo = (history: AgentInput['history']) => awayReply({ profile, history }, echo);

describe('away notice with autonomy off', () => {
  it('sends it on the first message and not again while it is the last thing sent', () => {
    expect(replyTo([{ role: 'user', content: 'oi' }])).toBe(away);
    expect(
      replyTo([
        { role: 'user', content: 'oi' },
        { role: 'assistant', content: `${away} Aqui é Lia.` },
        { role: 'user', content: 'posso marcar?' },
      ]),
    ).toBeNull();
  });

  it('sends it again after the professional answered', () => {
    expect(
      replyTo([
        { role: 'assistant', content: away },
        { role: 'assistant', content: '[o profissional respondeu] Oi! Tenho quinta.' },
        { role: 'user', content: 'e sexta?' },
      ]),
    ).toBe(away);
  });
});
