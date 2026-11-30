import { describe, expect, it } from 'vitest';
import { legalHref, LEGAL_PAGES, withTocReturns } from './legal-pages.ts';

describe('legalHref', () => {
  it('maps docs/legal file links to site paths', () => {
    expect(legalHref('politica-de-privacidade.md')).toBe('/privacidade');
    expect(legalHref('aviso-privacidade-paciente.md')).toBe('/aviso-ao-paciente');
  });
  it('keeps other links', () => {
    expect(legalHref('https://example.com/a.md')).toBe('https://example.com/a.md');
    expect(legalHref('/precos')).toBe('/precos');
  });
  it('has unique slugs', () => {
    expect(new Set(LEGAL_PAGES.map((p) => p.slug)).size).toBe(LEGAL_PAGES.length);
  });
});

describe('withTocReturns', () => {
  it('puts the way back between sections, not before the first or after the last', () => {
    const out = withTocReturns('<p>a</p><h2 id="x">X</h2><p>b</p><h2 id="y">Y</h2><p>c</p>');
    expect(out.match(/Voltar ao sumário/g)).toHaveLength(1);
    expect(out.indexOf('Voltar ao sumário')).toBeGreaterThan(out.indexOf('<p>b</p>'));
    expect(out.indexOf('Voltar ao sumário')).toBeLessThan(out.indexOf('id="y"'));
  });
  it('leaves a text without sections alone', () => {
    expect(withTocReturns('<p>a</p>')).toBe('<p>a</p>');
  });
});
