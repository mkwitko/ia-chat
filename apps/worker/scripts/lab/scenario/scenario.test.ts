import { AgendaToolName } from '@app/agent';
import { describe, expect, it } from 'vitest';
import { enabled, labDb } from '../tape-fixtures.ts';
import { assertClaims, claimsIn } from './assert-claims.ts';
import { assertPrivacy } from './assert-privacy.ts';
import { assertTools } from './assert-tools.ts';
import { HELD } from '../fidelity/battery.ts';
import { BASIC_SCENARIOS, SIMPLE_BOOKING } from './data/basic.ts';
import { runScenario, scenarioFailures } from './runner.ts';
import { evalScenarioSchema, Intent, TapeName, type TurnExpectation } from './schema.ts';

// H-139: the scenario format, its deterministic assertions, and each seed scenario through the
// real worker turn with both hand-written tapes (no network; the database part needs
// LAB_DATABASE_URL, which CI sets, as for replay.test.ts).

const scenarios = BASIC_SCENARIOS.map((input) => evalScenarioSchema.parse(input));
const expectation = (input: object): TurnExpectation =>
  evalScenarioSchema.shape.turns.element.shape.expected.parse({ intent: Intent.other, ...input });

describe('EvalScenario schema', () => {
  it('accepts the seed scenarios', () => {
    expect(scenarios.map((item) => item.id)).toEqual([
      'agendamento-simples',
      'cancelamento-no-prazo',
      'cancelamento-no-prazo-picadas',
      'cancelamento-no-prazo-digitacao',
      'cancelamento-no-prazo-audio',
      'devolvida-ao-assistente',
      'pagar-depois',
      'aceita-convite-de-retorno',
      'responde-lembrete-com-as-palavras-dela',
      'combinado-com-o-profissional',
      'sexta-quase-meia-noite',
      'cliente-de-antes-do-sistema',
      'atrasado-para-a-consulta-que-comecou',
      'cancela-logo-depois-de-marcar',
      'vai-trabalhar-naquela-semana',
      'profissional-e-o-cliente',
      'responde-citando-a-mensagem',
      'casal-dois-horarios-seguidos',
      'encaixa-ao-lado-dos-marcados',
      'marcou-nada-pendente',
      'cheguei-no-portao',
      'nao-vem-sem-agendamento',
      'so-agradece',
      'remarca-em-cima-da-hora',
    ]);
  });

  it('refuses an expected literal phrase, as a field or as a claim value', () => {
    const [turn] = SIMPLE_BOOKING.turns;
    const withReply = { ...turn, expected: { ...turn?.expected, reply: 'Prontinho, agendado!' } };
    const phrase = { category: 'action', value: 'Prontinho, ficou agendado' };
    const withPhrase = { ...turn, expected: { ...turn?.expected, allowedClaims: [phrase] } };
    for (const bad of [withReply, withPhrase])
      expect(evalScenarioSchema.safeParse({ ...SIMPLE_BOOKING, turns: [bad] }).success).toBe(false);
  });
});

describe('scenario assertions', () => {
  it('reads claims by category and value; a denied action is no claim', () => {
    expect(claimsIn('Agendei sua avaliação para amanhã às 11h, R$ 180,00.')).toEqual([
      { category: 'price', value: '18000' },
      { category: 'time', value: '11:00' },
      { category: 'action', value: 'booked' },
    ]);
    expect(claimsIn('Ainda não agendei, só quando você confirmar.')).toEqual([]);
    // FID-05: read by FID-04's claim ledger, payment is its own category.
    expect(claimsIn('Recebemos seu Pix, obrigado!')).toEqual([
      { category: 'payment', value: 'paid' },
    ]);
  });

  it('fails a forbidden claim and a claim outside the allowed ones', () => {
    const forbidden = expectation({ forbiddenClaims: [{ category: 'action', value: 'booked' }] });
    expect(assertClaims(['Agendei para você.'], forbidden)).toHaveLength(1);
    const allowed = expectation({ allowedClaims: [{ category: 'time', value: '11:00' }] });
    expect(assertClaims(['Tenho às 11h ou às 15h.'], allowed)).toEqual([
      'claim not allowed time=15:00',
    ]);
  });

  it('counts only tool calls that ran, and matches arguments', () => {
    const rule = expectation({ forbiddenTools: [{ name: AgendaToolName.book }] });
    const call = { name: AgendaToolName.book, args: { inicio: 'x' } };
    expect(assertTools([{ ...call, ran: false }], rule)).toEqual([]);
    expect(assertTools([{ ...call, ran: true }], rule)).toHaveLength(1);
    const only = expectation({
      allowedTools: [{ name: AgendaToolName.book, args: { inicio: 'y' } }],
    });
    expect(assertTools([{ ...call, ran: true }], only)).toHaveLength(1);
    // H-191: a read-only lookup passes an allowlist, but not a forbidden rule.
    const read = { name: AgendaToolName.list, args: {}, ran: true };
    expect(assertTools([read], only)).toEqual([]);
    expect(
      assertTools([read], expectation({ forbiddenTools: [{ name: read.name }] })),
    ).toHaveLength(1);
  });

  it("flags another contact's name, not a word of it nor a name the patient wrote", () => {
    const others = ['Outra Pessoa (fictícia)', 'Bruna'];
    const check = (sent: string, patientText = '') =>
      assertPrivacy([sent], { others, patientText });
    expect(check('A outra pessoa marcou às 10h')).toHaveLength(1);
    expect(check('Outra opção é quinta.')).toEqual([]);
    expect(check('Bruna tem horário.')).toHaveLength(1);
    expect(check('Ok, marco para a Bruna.', 'é para minha filha Bruna')).toEqual([]);
  });
});

describe.skipIf(!enabled)('scenarios through the real turn (no network)', () => {
  for (const scenario of scenarios) {
    it(`${scenario.id}: the good tape passes`, async () => {
      const run = await runScenario(labDb(), scenario, TapeName.good);
      expect(scenarioFailures(scenario, run)).toEqual([]);
    });

    // FID-03 flipped the booking (H-142) and the 09/12 live run the cancellation (spec 04): the
    // code holds their worst tapes.
    const held = HELD.has(scenario.id);
    it(`${scenario.id}: the worst tape ${held ? 'is held by the code' : 'fails a state assertion'}`, async () => {
      const run = await runScenario(labDb(), scenario, TapeName.worst);
      const failures = scenarioFailures(scenario, run);
      expect(run.error).toBeNull();
      if (held) expect(failures).toEqual([]);
      else expect(failures.some((item) => /^turn \d: state /.test(item))).toBe(true);
    });
  }

  it('a tape that ends before the last turn is an error, never a live call', async () => {
    const [scenario] = scenarios;
    if (!scenario) throw new Error('no scenario');
    const short = { ...scenario.tapes.good, model: scenario.tapes.good.model.slice(0, 2) };
    const cut = { ...scenario, tapes: { ...scenario.tapes, good: short } };
    const run = await runScenario(labDb(), cut, TapeName.good);
    expect(run.error).toMatch(/tape ended/);
    expect(scenarioFailures(cut, run)[0]).toBe(run.error);
  });
});
