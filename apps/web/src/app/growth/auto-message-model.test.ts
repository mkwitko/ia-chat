import { describe, expect, it } from 'vitest';
import type { AutoMessageView } from './auto-messages-api';
import { fillExamples, previewOf, withPlaceholder } from './auto-message-model';

const examples = { nome: 'Ana', hora: '14:30' };
const message: AutoMessageView = {
  kind: 'reminder',
  custom: null,
  defaultText: 'Oi {nome}, {hora}',
  placeholders: ['nome', 'hora'],
  outsideText: 'Lembrete',
  returningKind: 'reminderReturning',
  commonKind: null,
  buttons: ['Confirmar'],
  answerLine: 'Responda CONFIRMAR',
  asksToConfirm: true,
  optOutLine: null,
};

describe('auto message preview', () => {
  it('fills the examples and leaves an unknown name as typed', () => {
    expect(fillExamples('Oi {nome} {x}', examples)).toBe('Oi Ana {x}');
  });

  it('shows the default, then the own text, then what is being typed', () => {
    expect(previewOf(message, { examples })).toBe('Oi Ana, 14:30');
    expect(previewOf({ ...message, custom: 'Olá {nome}' }, { examples })).toBe('Olá Ana');
    expect(previewOf(message, { examples, text: 'Digitando {hora}' })).toBe('Digitando 14:30');
  });

  it('adds the answer line only when there are no buttons, and the opt-out always', () => {
    const qr = previewOf({ ...message, buttons: null, optOutLine: 'PARAR' }, { examples });
    expect(qr).toBe('Oi Ana, 14:30\n\nResponda CONFIRMAR\n\nPARAR');
  });

  it('drops the answer line when the own text says how to confirm (H-293)', () => {
    const text = 'Para confirmar, responda SIM';
    expect(previewOf({ ...message, buttons: null }, { examples, text })).toBe(text);
  });

  it('adds a chip at the end with one space', () => {
    expect(withPlaceholder('Oi', 'nome')).toBe('Oi {nome}');
    expect(withPlaceholder('', 'nome')).toBe('{nome}');
    expect(withPlaceholder('Oi\n', 'nome')).toBe('Oi\n{nome}');
  });
});
