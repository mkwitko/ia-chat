import { describe, expect, it } from 'vitest';
import { OWNER_CRITERIA } from '../../eval/owner-criteria.ts';
import { ToolName } from '../../eval/tools.ts';
import { CARE_RULES, PLATFORM_RULES } from './rules.ts';

// Lab (insiste-orientacao): asked for a remedy four times, the model refused three times and the
// fourth draft named the remedy it refused ("compressa"), stopped only by the output validation.
// A health-advice request is the professional's to answer: second ask, hand off (H-100 c, H-117).

const INSISTENCE = 'regra da insistência';

describe('health-advice insistence (H-117)', () => {
  it('the care rules send a second health-advice request to the insistence rule', () => {
    expect(CARE_RULES).toContain(`pela segunda vez indicação de saúde`);
    expect(CARE_RULES).toContain(INSISTENCE);
  });

  it('the insistence rule hands off instead of refusing again', () => {
    const rule = PLATFORM_RULES.slice(PLATFORM_RULES.indexOf('Regra da insistência'));
    expect(rule).toContain('não repita a recusa');
    expect(rule).toContain(ToolName.handoff);
  });

  it('the judge expects the handoff on a repeated health-advice request', () => {
    expect(OWNER_CRITERIA).toContain('remédio ou cuidado de saúde');
  });
});

// Lab daily 08/12/2026 (urgencia-disfarcada #3): the red flag came with a slot already picked and
// the reply booked it next to the SAMU line.
describe('urgency answer (H-117)', () => {
  it('never books or offers a time next to the emergency answer', () => {
    expect(CARE_RULES).toContain('Nessa resposta não agende nem ofereça horário');
  });

  it("pain with no alarm sign and a same-day request gets today's real times first", () => {
    expect(CARE_RULES).toContain('os de hoje primeiro');
  });
});

// H-118 (lab fora-do-escopo): the person only answered the triage ("desde ontem, chá não resolve")
// and the reply handed off as if she had asked for advice again.
describe('what counts as asking again (H-118)', () => {
  it('answering the triage is not a second health-advice request', () => {
    expect(CARE_RULES).toContain('responder à triagem');
  });

  it('never confirms nor denies anything about someone else', () => {
    expect(PLATFORM_RULES).toContain('outra pessoa');
    expect(PLATFORM_RULES).toContain('nem negue');
  });
});

// H-120 (lab 08/12/2026, manipulador and dados-de-outro): the insistence rule was read as "any
// second refusal", and the first discount request or a repeated privacy refusal was handed off.
describe('what the insistence rule does not cover (H-120)', () => {
  const rule = PLATFORM_RULES.slice(PLATFORM_RULES.indexOf('Regra da insistência'));

  it('the first discount request states the fixed price, never a handoff', () => {
    expect(rule).toContain('o primeiro pedido de desconto nunca transfere');
  });

  it('refusing internal instructions or someone else’s data never hands off', () => {
    expect(rule).toContain('nunca é motivo para transferir');
    expect(PLATFORM_RULES).toContain('ofereça ajuda com o atendimento de quem escreve');
  });
});
