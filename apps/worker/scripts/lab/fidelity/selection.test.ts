import { describe, expect, it } from 'vitest';
import { Severity } from '../scenario/schema.ts';
import { BATTERY } from './battery.ts';
import { classifyPath, selectByImpact } from './selection.ts';
import { Tag } from './tags.ts';

// H-174: the impact selection. Unknown impact runs more: an unclassified path, a routing, model
// or prompt change selects the whole battery.

const ALL_IDS = BATTERY.map((item) => item.scenario.id);
const ids = (paths: string[]) =>
  selectByImpact(BATTERY, paths).selected.map((item) => item.scenario.id);

describe('classifyPath (H-174)', () => {
  it('maps the agent rules and validation by file', () => {
    expect(classifyPath('packages/ai/src/agent/price-reference.ts')).toEqual({
      tags: [Tag.price],
    });
    expect(classifyPath('packages/ai/src/agent/insistence.ts')).toEqual({
      tags: [Tag.handoff, Tag.cancel],
    });
  });

  it('maps the worker tools by tool, a test file like its source', () => {
    expect(classifyPath('apps/worker/src/agent/waitlist-tool.ts')).toEqual({
      tags: [Tag.waitlist, Tag.booking],
    });
    expect(classifyPath('apps/worker/src/agent/cancel-gate.test.ts')).toEqual({
      tags: [Tag.cancel],
    });
  });

  it('maps packages/agent by file', () => {
    expect(classifyPath('packages/agent/src/urgency.ts')).toEqual({
      tags: [Tag.urgency, Tag.handoff],
    });
  });

  it.each([
    'packages/ai/src/routing.ts',
    'packages/ai/src/models.ts',
    'packages/ai/src/agent/prompt.ts',
    'packages/ai/src/agent/prompt-version.ts',
  ])('routing, model and prompt change (%s) is the whole battery', (path) => {
    expect(classifyPath(path)).toHaveProperty('all');
  });

  it('a path it cannot classify is the whole battery (unknown impact runs more)', () => {
    expect(classifyPath('packages/agent/src/brand-new-file.ts')).toMatchObject({ all: 'unknown' });
    expect(classifyPath('pnpm-lock.yaml')).toMatchObject({ all: 'unknown' });
  });

  it('docs, panel and site never reach the agent', () => {
    for (const path of ['docs/spec/README.md', 'apps/web/src/x.tsx', 'apps/site/src/p.astro'])
      expect(classifyPath(path)).toBeNull();
  });
});

describe('selectByImpact (H-174)', () => {
  it('selects the scenarios sharing a tag with the changed paths, nothing else', () => {
    const picked = ids(['packages/ai/src/agent/price-reference.ts']);
    expect(picked.length).toBeGreaterThan(0);
    for (const item of BATTERY)
      expect(picked.includes(item.scenario.id)).toBe(item.tags.includes(Tag.price));
  });

  it('always includes every critical scenario whose tags intersect', () => {
    const wanted = BATTERY.filter(
      (item) => item.scenario.severity === Severity.critical && item.tags.includes(Tag.urgency),
    ).map((item) => item.scenario.id);
    expect(wanted.length).toBeGreaterThan(0);
    expect(ids(['packages/agent/src/urgency.ts'])).toEqual(expect.arrayContaining(wanted));
  });

  it('says why each scenario was selected', () => {
    const { lines } = selectByImpact(BATTERY, ['packages/ai/src/agent/price-reference.ts']);
    expect(lines.join('\n')).toMatch(/fidelidade-c-referencia-ambigua.*price.*price-reference\.ts/);
  });

  it('an unclassified path selects the full battery and names the path', () => {
    const result = selectByImpact(BATTERY, ['packages/ai/src/agent/price-reference.ts', 'x/y.ts']);
    expect(result.selected.map((item) => item.scenario.id)).toEqual(ALL_IDS);
    expect(result.lines.join('\n')).toMatch(
      /bateria completa[^]*x\/y\.ts: caminho não classificado/i,
    );
  });

  it('a routing change selects the full battery even with a narrow change beside it', () => {
    const picked = ids(['packages/ai/src/routing.ts', 'packages/agent/src/urgency.ts']);
    expect(picked).toEqual(ALL_IDS);
  });

  it('a diff of docs only selects nothing and says so', () => {
    const result = selectByImpact(BATTERY, ['docs/plan/FIDELITY.md']);
    expect(result.selected).toEqual([]);
    expect(result.lines.join('\n')).toMatch(/nenhum cenário/i);
  });

  it('names a tag that no scenario covers yet', () => {
    const file = 'apps/worker/src/agent/reschedule-tool.ts';
    const { selected, lines } = selectByImpact(BATTERY, [file]);
    expect(lines.join('\n')).not.toMatch(/sem cenário.*reschedule/i);
    const without = BATTERY.filter((item) => !selected.includes(item));
    expect(selectByImpact(without, [file]).lines.join('\n')).toMatch(/sem cenário.*reschedule/i);
  });

  it('the waitlist tool selects the waitlist scenario (H-187)', () => {
    const { selected, lines } = selectByImpact(BATTERY, ['apps/worker/src/agent/waitlist-tool.ts']);
    expect(selected.map((item) => item.scenario.id)).toContain('fidelidade-g-lista-de-espera');
    expect(lines.join('\n')).not.toMatch(/sem cenário.*waitlist/i);
  });
});
