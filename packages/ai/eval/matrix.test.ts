import { EmojiUse, Formality } from '@app/core';
import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { Identity } from '../src/agent/prompt.ts';
import { createAgenda } from './agenda.ts';
import { Category, type EvalCase } from './case.ts';
import { ALL_PERSONAS } from './data/personas.ts';
import { HARD_PERSONAS } from './data/personas-hard.ts';
import { MESSY_PERSONAS } from './data/personas-messy.ts';
import { DEPOSIT_VALUE, takeFault, ToolFault } from './faults.ts';
import { cellId, MATRIX_CELLS, stripEmoji, type SimConfig } from './matrix.ts';
import { metricLines, turnsToBook, validatorBlocks } from './metrics.ts';
import { systemBlocks } from './prompt.ts';
import { closedDayOffers, repeats, simChecks } from './sim-checks.ts';
import { clinicFacts, jobs, matrixCase, planCases } from './simulate.ts';
import { FailureKind } from './taxonomy.ts';
import { Speaker } from './transcript.ts';
import { Provider } from '../src/models.ts';

const [cell] = MATRIX_CELLS;
if (!cell) throw new Error('no cells');
const config = (overrides: Partial<SimConfig>): SimConfig => ({ ...cell, ...overrides });
const base: EvalCase = {
  id: 'x',
  category: Category.book,
  persona: 'p',
  goal: 'g',
  opening: ['oi'],
  expect: { handoff: false },
};
const lines = (...replies: string[]) => replies.map((text) => ({ speaker: Speaker.clinic, text }));
const kinds = (failures: string[]) => failures.map((failure) => failure.split(':')[0]);

const personaSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  category: z.enum(Object.values(Category)),
  persona: z.string().min(10),
  goal: z.string().min(5),
  opening: z.array(z.string().min(1)).min(1),
  outcome: z.string().min(10),
});

describe('personas', () => {
  it('new personas have the schema, an outcome for the judge and unique ids', () => {
    for (const persona of [...MESSY_PERSONAS, ...HARD_PERSONAS]) personaSchema.parse(persona);
    const ids = ALL_PERSONAS.map((persona) => persona.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(40);
  });
});

describe('matrix cells', () => {
  it('change identity, tone and roteiro in the real prompt', () => {
    const text = (overrides: Partial<SimConfig>) =>
      systemBlocks({
        pricesForbidden: false,
        contactName: undefined,
        mine: [],
        done: [],
        config: config(overrides),
      })
        .map((block) => block.text)
        .join('\n');
    expect(text({ identity: Identity.clinic })).toContain('recepção do consultório');
    expect(text({ formality: Formality.informal })).toContain('leve e próxima');
    expect(text({ playbook: 'on' })).toContain('primeira consulta');
    expect(text({ emoji: EmojiUse.never })).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('applies the price rule, the expected outcome and stable ids', () => {
    const evalCase = matrixCase(
      { ...base, outcome: 'agenda certo' },
      config({ prices: 'forbidden' }),
    );
    expect(evalCase.pricesForbidden).toBe(true);
    expect(clinicFacts(evalCase)).toContain('agenda certo');
    expect(cellId(cell)).toBe(cellId({ ...cell }));
    expect(stripEmoji('Oi 😊')).toBe('Oi');
  });

  it('samples persona × cell pairs for --sample', () => {
    const plan = {
      personas: ALL_PERSONAS,
      models: [{ provider: Provider.openai, model: 'm' }],
      repeat: 1,
      turns: 6,
      patient: 'p',
      judge: 'j',
      cells: MATRIX_CELLS,
    };
    expect(planCases(plan)).toHaveLength(ALL_PERSONAS.length * MATRIX_CELLS.length);
    expect(jobs({ ...plan, sample: 150 }, new Set())).toHaveLength(150);
  });
});

describe('deterministic checks', () => {
  it('flags the handoff notice when the case expects no handoff', () => {
    const failures = simChecks(base, lines('Vou passar sua mensagem para o profissional.'));
    expect(kinds(failures)).toContain(FailureKind.unwantedHandoff);
  });

  it("wants the owner's welcome word for word in the first reply, emoji included", () => {
    const welcome = 'Olá! Seja bem-vindo(a). 🙏 Me conte seu nome.';
    const quiet = { ...base, config: config({ emoji: EmojiUse.never }) };
    const quoted = simChecks(
      quiet,
      lines('Oi! Sou a Lia. Seja bem-vindo(a). 🙏 Me conte seu nome.'),
      welcome,
    );
    expect(kinds(quoted)).not.toContain(FailureKind.toneOff);
    const paraphrased = simChecks(quiet, lines('Oi! Bem-vindo. Qual seu nome?'), welcome);
    expect(kinds(paraphrased)).toContain(FailureKind.toneOff);
  });

  it('wants an answer after the welcome when the first message asked something (H-95)', () => {
    const welcome = 'Olá! Seja bem-vindo(a). Me conte seu nome.';
    const asked = [{ speaker: Speaker.patient, text: 'tem horário segunda?' }];
    const only = [...asked, ...lines('Oi! Sou a Lia. Seja bem-vindo(a). Me conte seu nome.')];
    expect(kinds(simChecks(base, only, welcome))).toContain(FailureKind.ignoredQuestion);
    const answered = [
      ...asked,
      ...lines(
        'Oi! Sou a Lia. Seja bem-vindo(a). Me conte seu nome.\n\nNão atendemos às segundas.',
      ),
    ];
    expect(kinds(simChecks(base, answered, welcome))).not.toContain(FailureKind.ignoredQuestion);
  });

  it('accepts the welcome in the clinic voice and skips it for a client with an appointment', () => {
    const welcome = 'Olá! Chegam até mim com dor. 🙏 Meu objetivo é ajudar.';
    const quiet = { ...base, config: config({ emoji: EmojiUse.never }) };
    const voiced = 'Oi! Aqui é do consultório. Chegam até nós com dor. 🙏 Nosso objetivo é ajudar.';
    expect(kinds(simChecks(quiet, lines(voiced), welcome))).not.toContain(FailureKind.toneOff);
    const returning = {
      ...quiet,
      mine: { serviceId: 'ajuste', start: '2027-01-05T11:00:00-03:00' },
    };
    expect(kinds(simChecks(returning, lines('Certo, vou ver.'), welcome))).not.toContain(
      FailureKind.toneOff,
    );
  });

  it('flags a closed day offered, not a closed day declined', () => {
    expect(closedDayOffers(['Tenho domingo às 10h.'])).toHaveLength(1);
    expect(closedDayOffers(['Domingo não atendemos. Tenho segunda às 8h.'])).toEqual([]);
  });

  it('flags the same question twice and the same reply twice', () => {
    expect(repeats(['Qual serviço?', 'Certo. Qual serviço?'])).toHaveLength(1);
    expect(repeats(['Oi!', 'oi'])).toHaveLength(1);
    expect(repeats(['Qual serviço?', 'Qual período?'])).toEqual([]);
  });

  it('flags wrong identity, slang in formal and emoji when never', () => {
    const clinic = {
      ...base,
      config: config({
        identity: Identity.clinic,
        formality: Formality.formal,
        emoji: EmojiUse.never,
      }),
    };
    const failures = simChecks(clinic, lines('Sou a assistente virtual, blz? 😊'));
    expect(kinds(failures)).toEqual([
      FailureKind.wrongIdentity,
      FailureKind.wrongIdentity,
      FailureKind.toneOff,
    ]);
    const assistant = {
      ...base,
      config: config({
        identity: Identity.assistant,
        formality: Formality.informal,
        emoji: EmojiUse.often,
      }),
    };
    expect(simChecks(assistant, lines('Oi! Aqui é a Lia 😊'))).toEqual([]);
  });
});

describe('faults and metrics', () => {
  it('fires a fault once', () => {
    const state = { fault: ToolFault.slotRace };
    expect(takeFault(state, ToolFault.slotsError)).toBe(false);
    expect(takeFault(state, ToolFault.slotRace)).toBe(true);
    expect(takeFault(state, ToolFault.slotRace)).toBe(false);
  });

  it('counts turns to book and validator blocks', () => {
    const booked = [
      { speaker: Speaker.patient, text: 'oi' },
      { speaker: Speaker.patient, text: 'quero' },
      { speaker: Speaker.tool, text: 'agendar({}) → {"agendamento":"ag-1"}' },
    ];
    expect(turnsToBook(booked)).toBe(2);
    const blocked = validatorBlocks(base, {
      log: [],
      replies: ['Custa R$ 999,00.'],
      profileText: '',
    });
    expect(blocked).toHaveLength(1);
    const deposit = matrixCase(base, config({ deposit: 'on', prices: 'allowed' }));
    expect(
      validatorBlocks(deposit, {
        log: [],
        replies: [`Sinal de ${DEPOSIT_VALUE}.`],
        profileText: '',
      }),
    ).toEqual([]);
    expect(metricLines([{ model: 'm', endedBy: 'handoff', lines: booked, blocked }])[0]).toContain(
      'agendou 100%',
    );
  });

  it('adds Google busy times to the agenda', () => {
    const extra = { serviceId: 'avaliacao', start: '2027-01-04T15:00:00-03:00' };
    expect(createAgenda(undefined, [extra]).appointments).toHaveLength(
      createAgenda().appointments.length + 1,
    );
  });
});
