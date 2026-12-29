import { describe, expect, it } from 'vitest';
import { fill, OPTIONS, templateOf, templates } from './template-fixtures';
import { found, slotOf, slotValue } from './template-model';
import { AGENDA_TEMPLATES } from './agenda-templates';

// H-291, stage 2: the templates about people and the clinic. Fictitious data.

const SLOT = slotValue({ startsAt: '2027-01-08T18:00:00.000Z', professionalId: 'p1' });

const Id = { day: 'day', visits: 'visits' } as const;

describe('agenda', () => {
  it('books someone of the list, or someone new with the phone', () => {
    const at = { service: 's1', day: '2027-01-08', slot: SLOT };
    const known = fill('visit-book', { person: 'ana', ...at });
    expect(known.ready).toBe(true);
    expect(known.changes[0]).toMatchObject({
      ...{ kind: 'visit_book', patient: { contactId: 'ana' }, serviceId: 's1' },
      ...{ professionalId: 'p1', startsAt: '2027-01-08T18:00:00.000Z' },
    });
    const fresh = { who: 'new', name: 'Caio', ...at };
    expect(fill('visit-book', { ...fresh, phone: '(11) 9000' }).ready).toBe(false);
    const { ready, changes } = fill('visit-book', { ...fresh, phone: '(11) 90000-7777' });
    expect(ready).toBe(true);
    expect(changes[0]?.patient).toEqual({ name: 'Caio', phone: '(11) 90000-7777' });
  });

  it('another day forgets the time chosen, and moving starts at the day it is', () => {
    const template = templateOf('visit-move');
    expect(fill('visit-move', { visit: 'v1' }).values.day).toBe('2027-01-08');
    const late = fill('visit-move', { visit: 'v1', slot: SLOT, day: '2027-01-09' });
    expect(late.changes[0]).toMatchObject({ appointmentId: 'v1' });
    const day = template.fields.find((one) => one.id === Id.day);
    expect(day?.resets).toBe(true);
    expect(slotOf('')).toBeNull();
  });

  it('marks only what already started', () => {
    const who = templateOf('visit-mark').fields.find((one) => one.id === Id.visits);
    expect(who?.choices?.(OPTIONS, {}).map((one) => one.value)).toEqual(['v2']);
    expect(fill('visit-mark', { outcome: 'no_show', visits: 'v2' }).changes).toEqual([
      { kind: 'visit_mark', appointmentId: 'v2', outcome: 'no_show' },
    ]);
  });
});

describe('conversations and charges', () => {
  it('never offers to give a personal contact back', () => {
    const field = templateOf('talk-return').fields[0];
    expect(field?.choices?.(OPTIONS, {}).map((one) => one.value)).toEqual(['t1']);
  });

  it('a charge needs an amount and a day still ahead', () => {
    const one = { person: 'ana', price: 'R$ 150' };
    expect(fill('charge-add', one)).toMatchObject({
      ready: true,
      changes: [{ amountCents: 15_000, dueDate: '2027-01-07', description: 'Atendimento' }],
    });
    expect(fill('charge-add', { ...one, price: 'R$ 0' }).ready).toBe(false);
    expect(fill('charge-add', { ...one, due: '2027-01-03' }).ready).toBe(false);
  });

  it('a package of the list fills the rest; a session needs one left', () => {
    expect(fill('package-sold', { person: 'ana', package: 'Pacote 10' })).toMatchObject({
      ready: true,
      changes: [{ name: 'Pacote 10', sessions: 10, priceCents: 150_000, paid: true }],
    });
    expect(fill('package-session', { person: 'bia' }).problem).toContain('sobrando');
    expect(fill('package-session', { way: 'back', person: 'bia' }).changes).toEqual([
      { kind: 'client_session', contactId: 'bia', packageId: 'k1', delta: -1 },
    ]);
  });
});

describe('clients', () => {
  it('finds by part of the name, without accents, or by the number', () => {
    const names = (search: string) => found(search, OPTIONS.clients).map((one) => one.id);
    expect(names('exem')).toEqual(['ana']);
    expect(names('8888')).toEqual(['ana']);
    expect(names('(11) 90000-8888')).toEqual(['ana']);
    expect(names('')).toHaveLength(2);
    expect(names('zeca')).toEqual([]);
  });

  it('only what changed in the file goes', () => {
    expect(fill('client-preferences', { person: 'ana' }).changes).toEqual([]);
    expect(
      fill('client-preferences', { person: 'ana', period: 'any', weekdays: '2' }).changes,
    ).toEqual([
      { kind: 'client_edit', contactId: 'ana', field: 'period', value: '' },
      { kind: 'client_edit', contactId: 'ana', field: 'weekdays', value: '2' },
    ]);
  });

  it('takes a label with a comma away whole', () => {
    expect(fill('client-tag', { way: 'remove', person: 'ana' }).changes).toEqual([
      { kind: 'client_edit', contactId: 'ana', field: 'tagRemove', value: 'a, b' },
    ]);
    expect(fill('client-tag', { way: 'remove', person: 'bia' }).ready).toBe(false);
  });
});

describe('manner and clinic', () => {
  it('pauses a rule whose text has commas', () => {
    expect(fill('rule-switches', { on: '' }).changes).toEqual([
      {
        ...{ kind: 'edit', field: 'playbookActive' },
        ...{ target: 'Pergunte o nome, sempre', value: 'off' },
      },
    ]);
  });

  it('a pending question goes with all the ones alike', () => {
    expect(fill('faq-unanswered', { answer: 'Sim, a partir de 5 anos' }).changes).toEqual([
      {
        ...{ kind: 'faq_add', question: 'Atende criança?', pendingIds: ['q1', 'q2'] },
        answer: 'Sim, a partir de 5 anos',
      },
    ]);
  });

  it('completes the address of a site, and the same ticks are no change', () => {
    expect(fill('business-contact', { website: 'exemplo.test' }).changes).toEqual([
      { kind: 'setting', key: 'website', value: 'https://exemplo.test' },
    ]);
    expect(fill('payment-methods', { paymentMethods: 'cash,pix' }).changes).toEqual([]);
  });

  it('no limit of spending is an answer', () => {
    expect(fill('usage-cap', {}).values.usageCap).toBe('R$ 150,50');
    expect(fill('usage-cap', { usageCap: '' }).changes).toEqual([
      { kind: 'setting', key: 'usageCap', value: '' },
    ]);
  });

  it('coming back only by hand is the start when nothing is set', () => {
    expect(fill('resume-after', {})).toMatchObject({ changes: [], ready: true });
    expect(fill('resume-after', { resumeAfter: '60' }).changes).toHaveLength(1);
  });

  it('every subject of the agenda has something to fill', () => {
    expect(AGENDA_TEMPLATES.every((one) => one.fields.length > 0)).toBe(true);
    expect(templates.length).toBeGreaterThan(50);
  });
});
