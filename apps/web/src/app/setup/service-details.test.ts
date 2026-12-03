import { describe, expect, it } from 'vitest';
import { detailsOf, filledCount } from './service-details';

describe('service details (H-80)', () => {
  it('counts only the fields with text', () => {
    expect(filledCount({ whatToBring: 'Toalha', attire: '  ', preparation: null })).toBe(1);
    expect(filledCount({})).toBe(0);
  });

  it('turns missing fields into empty text for the form', () => {
    expect(detailsOf({ attire: 'Roupa leve' })).toEqual({
      whatToBring: '',
      preparation: '',
      attire: 'Roupa leve',
      cancellationPolicy: '',
    });
  });
});
