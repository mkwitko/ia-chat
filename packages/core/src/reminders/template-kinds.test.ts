import { describe, expect, it } from 'vitest';
import { MessageTemplates } from './templates.ts';
import {
  TEMPLATE_KINDS,
  TemplateKind,
  defaultText,
  fromMetaBody,
  previewTemplate,
  toMetaBody,
  versionedName,
} from './template-kinds.ts';
import { TemplateProblem, templateProblems } from './template-rules.ts';

const problems = (text: string, kind: TemplateKind = TemplateKind.confirmation) =>
  templateProblems(kind, text);

describe('template kinds', () => {
  it('rebuilds every signup default from its text and suffix', () => {
    for (const kind of Object.values(TemplateKind)) {
      for (const { source, suffix } of TEMPLATE_KINDS[kind].variants) {
        const rebuilt = toMetaBody(defaultText(kind), suffix);
        const { order } = TEMPLATE_KINDS[kind];
        expect(rebuilt.body).toBe(source.body);
        expect(rebuilt.params).toEqual(order);
      }
    }
  });

  it('numbers placeholders by first appearance and reuses repeated ones', () => {
    const made = toMetaBody('Oi {nome}, {hora} de {data} com {nome}.', '');
    expect(made.body).toBe('Oi {{1}}, {{2}} de {{3}} com {{1}}.');
    expect(made.params).toEqual(['nome', 'hora', 'data']);
    expect(made.example).toEqual(['Ana', '14:30', '15/03/2027']);
  });

  it('turns a stored body back into the professional text', () => {
    const made = toMetaBody('Oi {nome}, {hora} de {data}.', ' Fim.');
    expect(fromMetaBody(made, ' Fim.')).toBe('Oi {nome}, {hora} de {data}.');
  });

  it('names versions after the signup name', () => {
    expect(versionedName('agendamento_confirmado', 1)).toBe('agendamento_confirmado');
    expect(versionedName('agendamento_confirmado', 3)).toBe('agendamento_confirmado_v3');
  });

  it('previews with the example values and the system lines', () => {
    expect(previewTemplate('Oi {nome}!', ' Fim.')).toBe('Oi Ana! Fim.');
  });

  it('keeps the new confirmation default', () => {
    expect(MessageTemplates.confirmation.body).toMatch(/Qualquer dúvida, estou à disposição\.$/);
  });
});

describe('template rules', () => {
  it('accepts the defaults', () => {
    for (const kind of Object.values(TemplateKind))
      expect(problems(defaultText(kind), kind)).toEqual([]);
  });

  it.each([
    ['', TemplateProblem.empty],
    ['{servico} confirmado em {data} às {hora}.', TemplateProblem.startsWithPlaceholder],
    ['Seu horário é em {data} às {hora}', TemplateProblem.endsWithPlaceholder],
    [
      'Horário: {data}{hora} confirmado, obrigado pela confiança.',
      TemplateProblem.adjacentPlaceholders,
    ],
    ['Horário: {data} {hora} confirmado, obrigado.', TemplateProblem.adjacentPlaceholders],
    ['Olá.\n\n\nTudo certo com {data} às 10h, até lá.', TemplateProblem.blankLines],
    ['😀😀😀😀😀😀😀 confirmado para {data} às 10h, até lá.', TemplateProblem.tooManyEmoji],
    ['{data} {servico} {hora} {local} ok.', TemplateProblem.tooManyPlaceholders],
    ['Confirmado. Veja em www.exemplo.com.br e fale conosco.', TemplateProblem.link],
    ['Confirmado, a consulta custa R$ 100 para você hoje.', TemplateProblem.price],
    ['Confirmado, {cpf} conferido para a sua consulta hoje.', TemplateProblem.unknownPlaceholder],
    ['x'.repeat(1100), TemplateProblem.tooLong],
  ])('refuses %j', (text, problem) => {
    expect(problems(text)).toContain(problem);
  });

  it('refuses the reminder Meta refused on 30/12/2026 (four variables, eight words)', () => {
    const refused =
      'Lembrete: {servico} em {data} às {hora}. Local: {local}. Responda CONFIRMAR para confirmar.';
    expect(problems(refused, TemplateKind.reminder)).toEqual([TemplateProblem.tooManyPlaceholders]);
  });

  it('only allows the placeholders of the kind', () => {
    expect(
      problems('Olá, {nome}, sua consulta em {data} segue de pé.', TemplateKind.confirmation),
    ).toEqual([]);
    expect(
      problems('Vamos marcar {hora}? Responda aqui, por favor.', TemplateKind.returnAlert),
    ).toContain(TemplateProblem.unknownPlaceholder);
  });
});
