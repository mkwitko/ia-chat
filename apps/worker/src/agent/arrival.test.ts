import { afterAll, describe, expect, it } from 'vitest';
import { HANDOFF_ABSENCE, HANDOFF_ON_ARRIVAL, ToolName, VisitNotice } from '@app/agent';
import { isAbsenceReason } from './absence-tool.ts';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { saysArrived } from './arrival.ts';
import { plain } from './turn-text.ts';

// H-301: "Cheguei" and "hoje não consigo ir" are answered; the professional is only told.

afterAll(() => db.client.$disconnect());

describe('what the text says', () => {
  it.each([
    'Cheguei',
    'Bom dia! Cheguei',
    'tô aqui na frente',
    'Sim, acho que cheguei. É em uma casa?',
  ])('arrival: %s', (text) => {
    expect(saysArrived(text)).toBe(true);
  });

  it.each([
    'ainda não cheguei',
    'cheguei em casa bem, obrigado',
    'quando eu chegar aviso',
    'cheguei a marcar com ele mas depois tive que viajar e não deu',
    'Quero marcar',
  ])('no arrival: %s', (text) => {
    expect(saysArrived(text)).toBe(false);
  });

  it.each([
    ['Paciente não vai conseguir vir hoje', true],
    ['Avisou que não poderá comparecer', true],
    ['Paciente vai faltar hoje', true],
    ['Quer falar com o profissional', false],
    ['Dor no peito e falta de ar', false],
    ['Ausência de sensibilidade na perna', false],
    ['Não consegue ir ao banheiro desde ontem', false],
    ['Não quer pagar o valor', false],
  ])('absence reason: %s', (reason, expected) => {
    expect(isAbsenceReason(plain(reason))).toBe(expected);
  });
});

async function reply(says: string, steps: Parameters<typeof scripted>[0]) {
  const scope = await conversation({ patientSays: says });
  const { model, prompts } = scripted(steps);
  return { reply: await agentWith(model)(turnOf(scope, [says])), prompts };
}
const handoff = (motivo: string) => ({ tool: ToolName.handoff, input: { motivo } });

describe('the assistant goes on answering', () => {
  it('arrival: the handoff is refused and the professional is told', async () => {
    const out = await reply('Cheguei', [handoff('paciente chegou'), { text: 'Pode entrar!' }]);
    expect(out.reply).toMatchObject({ handoff: false, visitNotice: VisitNotice.arrived });
    expect(JSON.stringify(out.prompts.at(-1))).toContain(HANDOFF_ON_ARRIVAL.erro);
  });

  it('absence with nothing booked: refused, told, and times are offered', async () => {
    const out = await reply('hoje não consigo ir', [
      handoff('não vai conseguir vir hoje'),
      { tool: ToolName.absence, input: {} },
      { text: 'Sem problema! Quer outro dia?' },
    ]);
    expect(out.reply).toMatchObject({ handoff: false, visitNotice: VisitNotice.absent });
    expect(JSON.stringify(out.prompts[1])).toContain(HANDOFF_ABSENCE.erro);
  });

  it('any other reason still hands off', async () => {
    const out = await reply('quero falar com ele', [handoff('pediu a pessoa'), { text: 'Aviso.' }]);
    expect(out.reply?.handoff).toBe(true);
    expect(out.reply?.visitNotice).toBeUndefined();
  });
});
