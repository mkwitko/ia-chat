import { JudgeQuestionId } from '@app/ai';
import { AgentCopy, VisitNotice } from '@app/agent';
import { ReadingKind, type FileSeen } from '@app/core';
import { Autonomy, MessageType } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// H-309: a file alone is answered by what it is. Fictitious data, no paid call.

afterAll(() => db.client.$disconnect());

const TOLD = { handoff: false, visitNotice: VisitNotice.file };
const ANSWER = 'Achou a entrada?';

async function send(files: (FileSeen | undefined)[], needed?: number, autonomy?: Autonomy) {
  const scope = await conversation({ answered: true, ...(autonomy ? { autonomy } : {}) });
  const fake = scripted([{ text: ANSWER }]);
  const judge = needed === undefined ? undefined : { needed };
  const blank = files.map(() => null);
  const turn = turnOf(scope, blank, MessageType.image);
  const messages = turn.messages.map((message, index) => ({ ...message, file: files[index] }));
  const reply = await agentWith(fake.model, { judge })({ ...turn, messages });
  return { reply, calls: fake.prompts.length };
}

describe('a file alone (H-309)', () => {
  it('says the value and the date of a receipt, and never that it arrived', async () => {
    const receipt = { amountCents: 125_000, paidOn: '2026-12-30' };
    const { reply, calls } = await send([{ kind: ReadingKind.receipt, receipt }]);
    expect(reply).toMatchObject(TOLD);
    expect(reply?.text.replaceAll('\u00a0', ' ')).toContain('R$ 1.250,00, do dia 30/12');
    expect(reply?.text).toContain('vai conferir');
    expect(reply?.text).not.toMatch(/confirmad|pago|caiu/);
    expect(calls).toBe(0);
  });

  it('names no value when the receipt was not readable', async () => {
    const { reply } = await send([{ kind: ReadingKind.receipt }]);
    expect(reply?.text).not.toContain('R$');
  });

  it('keeps an exam for the visit, without a word about it, and offers a time', async () => {
    const { reply, calls } = await send([{ kind: ReadingKind.medicalRequest }]);
    expect(reply).toMatchObject({ ...TOLD, text: AgentCopy.examReceived(false) });
    expect(calls).toBe(0);
  });

  it('does not answer a good-morning card, nor tell anybody', async () => {
    expect((await send([{ kind: ReadingKind.greeting }], 1)).reply).toBeNull();
  });

  it('another photo: Jev decides, and the professional is told either way', async () => {
    const quiet = await send([{ kind: ReadingKind.place }], 0.1);
    expect(quiet.reply).toMatchObject({ ...TOLD, silent: true, text: '' });
    expect(quiet.calls).toBe(0);
    const answered = await send([{ kind: ReadingKind.place }], 0.9);
    expect(answered.reply).toMatchObject({ ...TOLD, text: ANSWER });
  });

  it('not read, Jev down or the assistant off: the answer of before', async () => {
    const before = { ...TOLD, text: AgentCopy.mediaReceived };
    expect((await send([undefined], 0.9)).reply).toMatchObject(before);
    expect((await send([{ kind: ReadingKind.other }])).reply).toMatchObject(before);
    const off = await send([{ kind: ReadingKind.other }], 0.9, Autonomy.off);
    expect(off.reply?.text).toContain(AgentCopy.mediaReceived);
    expect(off.calls).toBe(0);
  });

  it('the question keeps its name', () => {
    expect(JudgeQuestionId.fileNeedsAnswer).toBe('arquivo_pede_resposta');
  });
});
