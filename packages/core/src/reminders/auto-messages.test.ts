import { describe, expect, it } from 'vitest';
import {
  ANSWER_LINE,
  AUTO_MESSAGE_DEFAULTS,
  AutoMessageKind,
  AutoTextProblem,
  OPT_OUT_LINE,
  autoMessagesSchema,
  autoTextProblem,
  readAutoMessages,
  renderAutoMessage,
} from './auto-messages.ts';

const values = {
  nome: 'Ana',
  servico: 'Sessão',
  data: '04/01/2027',
  hora: '09:00',
  local: 'Rua A, 1',
};

describe('renderAutoMessage', () => {
  it('uses the formatted default without inviting to reschedule on the confirmation', () => {
    const text = renderAutoMessage({ kind: AutoMessageKind.confirmation, values });
    expect(text).toBe(
      '✅ *Agendamento confirmado*\n\nSessão\n04/01/2027 às 09:00\n📍 Rua A, 1\n\nQualquer dúvida, estou à disposição.',
    );
    expect(text).not.toMatch(/remarcar/i);
  });

  it('uses the own text and falls back for missing values', () => {
    const text = renderAutoMessage({
      kind: AutoMessageKind.confirmation,
      custom: 'Oi {nome}, {servico} em {local}',
      values: { nome: ' ', servico: 'Sessão' },
    });
    expect(text).toBe('Oi tudo bem, Sessão em o endereço combinado');
  });

  it('never fills a value twice or leaves unknown braces', () => {
    const text = renderAutoMessage({
      kind: AutoMessageKind.confirmation,
      custom: 'A {nome} {foo}',
      values: { nome: '{hora}' },
    });
    expect(text).toBe('A {hora} ');
  });

  it('appends the answer line without buttons and the opt-out on the return alert', () => {
    const reminder = { kind: AutoMessageKind.reminder, values };
    expect(renderAutoMessage(reminder)).toContain(ANSWER_LINE);
    expect(renderAutoMessage({ ...reminder, buttons: true })).not.toContain(ANSWER_LINE);
    expect(renderAutoMessage({ kind: AutoMessageKind.returnAlert, values })).toMatch(
      new RegExp(`${OPT_OUT_LINE}$`),
    );
  });

  it('leaves how to confirm to an own text that says it (H-293)', () => {
    const custom = 'Oi {nome}! Para confirmar, é só responder SIM.';
    const text = renderAutoMessage({ kind: AutoMessageKind.reminder, custom, values });
    expect(text).not.toContain(ANSWER_LINE);
  });

  it('keeps the system line and the opt-out whatever the own text says (H-290)', () => {
    const systemLine = 'https://g.page/r/exemplo';
    const kind = AutoMessageKind.reviewRequest;
    const text = renderAutoMessage({ kind, custom: 'Conte como foi, {nome}', values, systemLine });
    expect(text).toContain('Conte como foi');
    expect(text.endsWith(`${systemLine}\n\n${OPT_OUT_LINE}`)).toBe(true);
  });

  it('keeps every default valid for its own kind', () => {
    for (const kind of Object.values(AutoMessageKind))
      expect(autoTextProblem(kind, AUTO_MESSAGE_DEFAULTS[kind])).toBeNull();
  });
});

describe('validation', () => {
  it('flags empty, long, links and unknown or unsupported placeholders', () => {
    const kind = AutoMessageKind.satisfaction;
    expect(autoTextProblem(kind, '  ')).toBe(AutoTextProblem.empty);
    expect(autoTextProblem(kind, 'a'.repeat(601))).toBe(AutoTextProblem.tooLong);
    expect(autoTextProblem(kind, 'veja https://x.com')).toBe(AutoTextProblem.link);
    expect(autoTextProblem(kind, 'veja meusite.com.br')).toBe(AutoTextProblem.link);
    expect(autoTextProblem(kind, 'Oi {cpf}')).toBe(AutoTextProblem.placeholder);
    expect(autoTextProblem(kind, 'Oi {hora}')).toBe(AutoTextProblem.placeholder);
    expect(autoTextProblem(kind, 'Oi {nome}')).toBeNull();
  });

  it('the freed slot must say its date and time (H-290)', () => {
    const kind = AutoMessageKind.waitlistOffer;
    expect(autoTextProblem(kind, 'Abriu uma vaga, quer?')).toBe(AutoTextProblem.missing);
    expect(autoTextProblem(kind, 'Vaga em {data} às {hora}, quer?')).toBeNull();
  });

  it('parses the stored object and ignores an invalid one on read', () => {
    expect(autoMessagesSchema.safeParse({ reminder: 'Oi {foo}' }).success).toBe(false);
    expect(autoMessagesSchema.safeParse({ other: 'x' }).success).toBe(false);
    expect(readAutoMessages({ reminder: 'Oi {foo}' })).toEqual({});
    expect(readAutoMessages({ reminder: 'Oi {nome}' })).toEqual({ reminder: 'Oi {nome}' });
  });
});
