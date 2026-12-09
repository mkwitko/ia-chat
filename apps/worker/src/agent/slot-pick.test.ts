import { describe, expect, it } from 'vitest';
import { ambiguousPick, type PickScene } from './slot-pick.ts';

// FID-03 (H-141): a pick among two or more times of one day needs the person to say which.
// The guard is high precision: whenever the time is clear, it stays quiet.

const THU = '2027-01-07';
const FRI = '2027-01-08';
const offered = [
  { day: THU, time: '09:00' },
  { day: THU, time: '15:00' },
  { day: FRI, time: '10:00' },
];

const scene = (patientText: string, extra: Partial<PickScene> = {}): PickScene => ({
  pick: { day: THU, time: '09:00' },
  offered,
  patientText,
  fromButton: false,
  lastReplyTimes: ['09:00', '15:00'],
  ...extra,
});

const FIRES = [
  'Pode ser quinta.',
  'pode ser quinta',
  'pode ser na qinta', // typo
  'quero marcar uma avaliação\npode ser quinta',
  'é minha primeira consulta, pode ser quinta',
  'quinta tá ótimo',
];

const QUIET: [string, Partial<PickScene>][] = [
  ['pode ser às 9h', {}],
  ['a das 9', {}],
  ['pode ser a primeira', {}],
  ['às 9 da manhã', {}],
  ['9 horas', {}],
  ['9', {}],
  ['ok\n9', {}], // fragmented: the hour alone on its own message
  ['quinta 09:00', {}],
  ['sim', { lastReplyTimes: ['09:00'] }], // the last reply asked about that one time
  ['Quinta', { fromButton: true }],
  ['', {}], // nothing readable (audio without transcript): not this guard's call
  ['pode ser', { pick: { day: FRI, time: '10:00' } }], // only one time that day
  ['pode ser a última', { pick: { day: THU, time: '15:00' } }],
  ['quinta às 3 da tarde', { pick: { day: THU, time: '15:00' } }],
];

describe('ambiguousPick (H-141)', () => {
  it.each(FIRES)('fires: %s', (text) => {
    expect(ambiguousPick(scene(text))).toBe(true);
  });

  it.each(QUIET)('stays quiet: %s', (text, extra) => {
    expect(ambiguousPick(scene(text, extra))).toBe(false);
  });

  it('fires for the afternoon time too when the person named another', () => {
    expect(ambiguousPick(scene('pode ser às 9h', { pick: { day: THU, time: '15:00' } }))).toBe(
      true,
    );
  });
});
