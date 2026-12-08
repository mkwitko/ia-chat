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

  it('lets the slots through once it is known or was asked', () => {
    for (const said of [
      signals({ patient: ['já vim antes, quero ajuste'] }),
      signals({ patient: ['quero marcar meu retorno'] }),
      signals({ patient: ['ajuste'], assistant: ['É sua primeira consulta comigo?'] }),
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
});
