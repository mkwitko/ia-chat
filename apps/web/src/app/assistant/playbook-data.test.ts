import { describe, expect, it } from 'vitest';
import { libraryOf } from '../setup/faq-library-data';
import { PLAYBOOK_MAX_STEP_CHARS, PLAYBOOK_MAX_STEPS } from './playbook-api';
import { DEFAULT_PLAYBOOKS, PlaybookTemplate, templateSteps } from './playbook-defaults';
import { SpecialtyGroup, specialtyGroup } from './specialty-group';
import { cleaned, followed, moved } from './use-steps';

// H-77: the ready roteiros and the question library never state a price or a time.

const PRICE_OR_TIME = [
  /R\$/,
  /\d\s*(reais|minutos?|min|horas?)\b/i,
  /\b\d{1,2}h\b/i,
  /\d{1,2}:\d{2}/,
];
const groups = Object.values(SpecialtyGroup);

describe('ready content (H-77)', () => {
  it('every ready roteiro fits the limits and has no price or time', () => {
    for (const group of groups) {
      const steps = DEFAULT_PLAYBOOKS[group];
      expect(steps.length).toBeLessThanOrEqual(PLAYBOOK_MAX_STEPS);
      for (const step of steps) {
        expect(step.length).toBeLessThanOrEqual(PLAYBOOK_MAX_STEP_CHARS);
        for (const pattern of PRICE_OR_TIME) expect(step).not.toMatch(pattern);
      }
    }
  });

  it('every template fits the limits, has no price or time, and area follows the specialty', () => {
    for (const template of Object.values(PlaybookTemplate)) {
      const steps = templateSteps(template, SpecialtyGroup.general);
      expect(steps.length).toBeGreaterThan(0);
      expect(steps.length).toBeLessThanOrEqual(PLAYBOOK_MAX_STEPS);
      for (const step of steps) {
        expect(step.length).toBeLessThanOrEqual(PLAYBOOK_MAX_STEP_CHARS);
        for (const pattern of PRICE_OR_TIME) expect(step).not.toMatch(pattern);
      }
    }
    expect(templateSteps(PlaybookTemplate.area, SpecialtyGroup.psychology)).toEqual(
      DEFAULT_PLAYBOOKS[SpecialtyGroup.psychology],
    );
  });

  it('every library has 10 to 15 questions and no answer with a price or a time', () => {
    for (const group of groups) {
      const items = libraryOf(group);
      expect(items.length).toBeGreaterThanOrEqual(10);
      expect(items.length).toBeLessThanOrEqual(15);
      for (const item of items)
        for (const pattern of PRICE_OR_TIME) expect(item.answer).not.toMatch(pattern);
    }
  });

  it('maps the areas to their group, anything else to general', () => {
    expect(specialtyGroup('quiropraxia')).toBe(SpecialtyGroup.chiropractic);
    expect(specialtyGroup('pilates')).toBe(SpecialtyGroup.physiotherapy);
    expect(specialtyGroup('estetica')).toBe(SpecialtyGroup.general);
    expect(specialtyGroup(null)).toBe(SpecialtyGroup.general);
  });
});

describe('roteiro draft', () => {
  it('moves a step and stays put at the edges', () => {
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('previews only the steps that are on and not blank, in order', () => {
    expect(
      followed([
        { text: ' A ', enabled: true },
        { text: 'B', enabled: false },
        { text: '  ', enabled: true },
        { text: 'C', enabled: true },
      ]),
    ).toEqual(['A', 'C']);
  });

  it('drops blank steps and trims the rest', () => {
    expect(
      cleaned([
        { text: '  Oi  ', enabled: true },
        { text: ' ', enabled: false },
      ]),
    ).toEqual([{ text: 'Oi', enabled: true }]);
  });
});
