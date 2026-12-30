import { describe, expect, it } from 'vitest';
import { fill, OPTIONS, templateOf, templates } from './template-fixtures';
import { matches, toggled, valuesOf, withValue } from './template-model';

// H-291: what the owner fills becomes the typed change. Fictitious data.

describe('the templates', () => {
  it('have one id each', () => {
    expect(new Set(templates.map((one) => one.id)).size).toBe(templates.length);
  });

  it('the price starts at the one of the chosen service, and only what changed goes', () => {
    expect(fill('service-price', {}).shown).toEqual(['service']);
    expect(fill('service-price', { service: 's2' }).values).toMatchObject({
      price: 'R$ 90,50',
      minutes: '30',
    });
    expect(fill('service-price', { service: 's1', price: 'R$ 200' }).changes).toEqual([
      { kind: 'service', serviceId: 's1', priceCents: 20_000 },
    ]);
    expect(fill('service-price', { service: 's1' }).changes).toEqual([]);
  });

  it('choosing another service forgets the price typed for the one before', () => {
    const template = templateOf('service-price');
    const [service] = template.fields;
    if (!service) throw new Error('no field');
    const typed = withValue(template, { service: 's1', price: 'R$ 999' }, [service, 's2']);
    expect(valuesOf(template, typed, OPTIONS).price).toBe('R$ 90,50');
  });

  it('switches several messages at once, each as its own kind', () => {
    expect(fill('message-switches', { on: 'review_request' }).changes).toEqual([
      { kind: 'setting', key: 'confirmationOn', value: 'off' },
      { kind: 'feature', feature: 'review_request', enabled: true },
    ]);
  });

  it('starts the hours at the ones of the first day, pause included', () => {
    const { values, changes, ready } = fill('week-hours', { days: '1,2', end: '17:00' });
    expect(values).toMatchObject({ start: '08:00', pauseStart: '12:00', pauseEnd: '14:00' });
    const windows = [
      { start: '08:00', end: '12:00' },
      { start: '14:00', end: '17:00' },
    ];
    expect(ready).toBe(true);
    expect(changes).toEqual([
      { kind: 'availability', weekday: 1, windows, professionalId: 'p1' },
      { kind: 'availability', weekday: 2, windows, professionalId: 'p1' },
    ]);
  });

  it('closing a day asks no hours and ends "sob consulta"', () => {
    const { shown, ready, changes } = fill('week-hours', { days: '6', state: 'closed' });
    expect(shown).toEqual(['days', 'state']);
    expect(ready).toBe(true);
    expect(changes).toEqual([
      { kind: 'availability', weekday: 6, windows: [], professionalId: 'p1' },
      { kind: 'on_request', weekday: 6, date: null, enabled: false, professionalId: 'p1' },
    ]);
  });

  it('says what is wrong with the hours', () => {
    expect(fill('date-hours', { date: '2027-02-01', start: '10:00', end: '09:00' })).toMatchObject({
      ready: false,
      problem: 'O fim precisa ser depois do começo.',
    });
    expect(
      fill('date-hours', { date: '2027-02-01', start: '08:00', end: '12:00', pauseStart: '10:00' })
        .problem,
    ).toContain('pausa');
  });

  it('a day off is one day until the end is said, and never ends before it starts', () => {
    expect(fill('time-off', { from: '2027-02-01' }).changes[0]).toMatchObject({
      fromDay: '2027-02-01',
      toDay: '2027-02-01',
    });
    expect(fill('time-off', { from: '2027-02-02', to: '2027-02-01' }).ready).toBe(false);
    expect(fill('time-off', { from: '2027-02-02', fromTime: '10:00' }).ready).toBe(false);
  });

  it('a discount in percent or in reais', () => {
    expect(fill('discount-add', { percent: '10' }).changes[0]).toMatchObject({
      ...{ serviceId: null, discount: 'percent', value: 10, condition: null },
    });
    expect(fill('discount-add', { type: 'fixed', amount: 'R$ 20' }).changes[0]).toMatchObject({
      ...{ discount: 'fixed', value: 2_000 },
    });
    expect(fill('discount-add', { percent: '120' }).ready).toBe(false);
  });
});

describe('the menu', () => {
  it('finds without accents, by subject too', () => {
    expect(matches('horario semana', 'Mudar meu horário na semana', 'Horários e folgas')).toBe(
      true,
    );
    expect(matches('ferias', 'Marcar folga ou férias')).toBe(true);
    expect(matches('pix', 'Marcar folga ou férias')).toBe(false);
  });

  it('a list with a limit takes no more, and keeps its order', () => {
    const field = { id: 'x', label: '', kind: 'checks', max: 2 } as const;
    const all = ['a', 'b', 'c'];
    expect(toggled(field, 'c', { all, item: 'a' })).toBe('a,c');
    expect(toggled(field, 'a,c', { all, item: 'b' })).toBe('a,c');
    expect(toggled(field, 'a,c', { all, item: 'a' })).toBe('c');
  });
});
