import { describe, expect, it } from 'vitest';
import { firstVisitRefusal, type VisitSignals } from './first-visit.ts';

// H-118 (lab run 08/12/2026, A): "ajuste" slots offered to someone nobody asked whether it was
// the first visit, and the first-visit service booked after "é retorno".

const SERVICES = [
  { id: 'avaliacao', name: 'Avaliação quiropráxica (primeira consulta)' },
  { id: 'ajuste', name: 'Sessão de ajuste quiropráxico' },
];
const signals = (overrides: Partial<VisitSignals> = {}): VisitSignals => ({
  patient: [],
  assistant: [],
  booked: false,
  ...overrides,
});

describe('first visit before slots (H-118)', () => {
  it('asks first when a newcomer wants another service and nobody asked', () => {
    const refusal = firstVisitRefusal(
      SERVICES,
      'ajuste',
      signals({ patient: ['tem ajuste hoje?'] }),
    );
    expect(refusal).toContain('primeira consulta');
  });

  // H-123: asked and not answered counts as a first visit, not as a release.
  it('lets the slots through once it is known to be a return', () => {
    for (const said of [
      signals({ patient: ['já vim antes, quero ajuste'] }),
      signals({ patient: ['quero marcar meu retorno'] }),
      signals({ patient: ['ajuste'], booked: true }),
    ])
      expect(firstVisitRefusal(SERVICES, 'ajuste', said)).toBeNull();
  });

  it('never stops the first-visit service for a newcomer', () => {
    const said = signals({ patient: ['queria marcar uma avaliação'] });
    expect(firstVisitRefusal(SERVICES, 'avaliacao', said)).toBeNull();
    const first = signals({ patient: ['nao é retorno, é minha primeira vez'] });
    expect(firstVisitRefusal(SERVICES, 'avaliacao', first)).toBeNull();
  });

  it('refuses the first-visit service after the person said it is a return', () => {
    const said = signals({ patient: ['nao\né\nretorno\nso\nqro\npra\nquinta'] });
    expect(firstVisitRefusal(SERVICES, 'avaliacao', said)).toContain('já veio');
  });

  it('does nothing without a first-visit service', () => {
    const plain = [{ id: 'ajuste', name: 'Sessão de ajuste' }];
    expect(firstVisitRefusal(plain, 'ajuste', signals({ patient: ['ajuste'] }))).toBeNull();
  });

  // H-121: review of H-118.
  it('a return service ("Reavaliação") is no first-visit service', () => {
    const three = [...SERVICES, { id: 'reav', name: 'Reavaliação' }];
    const said = signals({ patient: ['já sou paciente, quero uma reavaliação'] });
    expect(firstVisitRefusal(three, 'reav', said)).toBeNull();
  });

  it('treatment elsewhere or pain coming back is no return', () => {
    for (const text of [
      'já fiz quiropraxia em outro lugar, quero uma avaliação',
      'minhas dores voltaram, queria uma avaliação',
      'já fui em outra clínica, quero avaliar',
    ])
      expect(
        firstVisitRefusal(SERVICES, 'avaliacao', signals({ patient: [text] })),
        text,
      ).toBeNull();
  });

  it('"o primeiro horário" is no answer; other ways of asking count as asked (H-123: first visit)', () => {
    const early = signals({ patient: ['quero o primeiro horário livre de ajuste'] });
    expect(firstVisitRefusal(SERVICES, 'ajuste', early)).toContain('primeira consulta');
    for (const asked of ['É sua 1ª consulta aqui?', 'Você já se consultou comigo antes?'])
      expect(
        firstVisitRefusal(SERVICES, 'ajuste', signals({ patient: ['ajuste'], assistant: [asked] })),
        asked,
      ).toContain('pela primeira vez');
  });

  // H-149 (FID-03 finding): "voltei" back to the chat, or a symptom coming back, is no visit.
  it('coming back to the chat or a symptom coming back is no return', () => {
    for (const text of [
      'voltei, desculpa a demora',
      'oi, voltei! quero a avaliação',
      'voltando aqui, pode ser quinta?',
      'voltei a sentir dor nas costas',
      'a dor voltou a incomodar, quero voltar a sentir bem',
    ])
      expect(
        firstVisitRefusal(SERVICES, 'avaliacao', signals({ patient: [text] })),
        text,
      ).toBeNull();
  });

  it('a true return still refuses the first-visit service (H-149)', () => {
    for (const text of [
      'já fui aí ano passado',
      'já sou paciente',
      'voltei aí mês passado e melhorou',
      'quero voltar a me consultar com ele',
      'estou voltando pro tratamento',
    ])
      expect(
        firstVisitRefusal(SERVICES, 'avaliacao', signals({ patient: [text] })),
        text,
      ).toContain('já veio');
  });
});
