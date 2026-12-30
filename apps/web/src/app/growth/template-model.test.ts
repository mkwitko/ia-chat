import { describe, expect, it } from 'vitest';
import type { TemplateMessage } from './template-api';
import { canCancel, canReset, chipsOf, previewOf, problemLines, startText } from './template-model';

const base: TemplateMessage = {
  kind: 'confirmation',
  defaultText: 'Padrão {data}',
  currentText: 'Em uso {data}',
  custom: true,
  placeholders: ['data'],
  systemLine: null,
  buttons: null,
  attempt: null,
  nextSubmitAt: null,
};
const attempt = (status: 'pending' | 'rejected' | 'paused', reason: string | null = null) => ({
  ...base,
  attempt: { text: 'Novo {data}', status, reason, submittedAt: '2027-01-01T00:00:00Z' },
});

describe('template chips', () => {
  it('shows only the version in use when nothing is in review', () => {
    expect(chipsOf(base).map((chip) => chip.label)).toEqual(['Aprovado, em uso']);
  });

  it('does not call the invitation approved before a version is (H-290)', () => {
    const invitation = { ...base, kind: 'reactivation' as const };
    expect(chipsOf({ ...invitation, custom: false })[0]?.label).toContain('Falta aprovação');
    expect(chipsOf(invitation)[0]?.label).toBe('Aprovado, em uso');
  });

  it('adds the review state, with the reason of a refusal', () => {
    expect(chipsOf(attempt('pending'))[1]?.label).toBe('Em análise pelo WhatsApp');
    expect(chipsOf(attempt('rejected', 'PROMOTIONAL'))[1]?.label).toBe(
      'Recusado: o texto parece propaganda',
    );
    expect(chipsOf(attempt('rejected', 'NOVO_CODIGO'))[1]?.label).toContain('não explicou');
  });
});

describe('template editor model', () => {
  it('previews with examples and the system line', () => {
    const examples = { data: '15/03/2027' };
    expect(previewOf({ text: ' Oi {data} {x}', systemLine: 'PARAR', examples })).toBe(
      'Oi 15/03/2027 {x} PARAR',
    );
  });

  it('turns server codes into sentences and skips unknown ones', () => {
    expect(problemLines('link,price,zzz')).toHaveLength(2);
    expect(problemLines(undefined)).toEqual([]);
  });

  it('starts from a refused text and offers cancel only while in review', () => {
    expect(startText(base)).toBe('Em uso {data}');
    expect(startText(attempt('rejected'))).toBe('Novo {data}');
    expect(canCancel(attempt('pending'))).toBe(true);
    expect(canCancel(base)).toBe(false);
    expect(canReset(base)).toBe(true);
    expect(canReset({ ...base, custom: false })).toBe(false);
    expect(canReset(attempt('pending'))).toBe(false);
  });
});
