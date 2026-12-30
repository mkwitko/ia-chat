import { describe, expect, it } from 'vitest';
import { patientTimesIn } from '@app/ai';
import {
  ambiguousPick,
  dayOnlyReply,
  type PickScene,
  unseenPick,
  wantsWaitlist,
} from './slot-pick.ts';

// FID-03 (H-141, H-156): a pick among two or more times of one day needs the person to say which.
// Clear only with the hour written, a button, a place in the listed times, or one time shown.

const THU = '2027-01-07';
const FRI = '2027-01-08';
const offered = [
  { day: THU, time: '09:00' },
  { day: THU, time: '15:00' },
  { day: FRI, time: '10:00' },
];

const scene = (patientText: string, extra: Partial<PickScene> = {}): PickScene => ({
  pick: { day: THU, time: '09:00' },
  offer: '',
  offered,
  patientText,
  turnText: patientText,
  fromButton: false,
  lastReplyTimes: ['09:00', '15:00'],
  replies: ['Tenho às 9h e às 15h.'],
  ...extra,
});

const FIRES = [
  'Pode ser quinta.',
  'pode ser quinta',
  'pode ser na qinta', // typo
  'quero marcar uma avaliação\npode ser quinta',
  'é minha primeira consulta, pode ser quinta',
  'quinta tá ótimo',
  '', // nothing readable (audio without transcript): a guess, H-156
];

/** H-156: the live failures: the database offer or the reply let the guess through. */
const GUESSES: [string, Partial<PickScene>][] = [
  // A second consultar_horarios in the turn left a single Thursday time; the reply listed two.
  ['Pode ser quinta.', { offered: [{ day: THU, time: '09:00' }] }],
  ['Pode ser quinta.', { offered: [] }], // no offer on record at all
  ['Pode ser quinta.', { lastReplyTimes: [] }], // the reply gave no readable time
  ['Pode ser quinta.', { lastReplyTimes: ['09:00', '15:00', '09:00'] }], // repeated, still two
  ['sim', { lastReplyTimes: ['09:00', '15:00'] }], // "sim" to a question with two times
  ['sim', { lastReplyTimes: ['15:00'] }], // the one time shown is not the pick
  [
    'sim',
    { lastReplyTimes: ['09:00', '10:00'], offered: [...offered, { day: THU, time: '10:00' }] },
  ],
  ['', { lastReplyTimes: ['09:00'] }], // one time shown but the person said nothing
  ['pode ser', { pick: { day: FRI, time: '10:00' } }], // the reply showed Thursday only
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
  [
    'pode ser',
    {
      lastReplyTimes: ['09:00', '10:00'],
      pick: { day: THU, time: '09:00' },
      offered: [
        { day: THU, time: '09:00' },
        { day: FRI, time: '10:00' },
      ],
    },
  ], // two days, one time each
  ['Quinta', { fromButton: true }],
  ['pode ser', { pick: { day: FRI, time: '10:00' }, lastReplyTimes: ['10:00'] }], // one time that day
  ['pode ser a última', { pick: { day: THU, time: '15:00' } }],
  ['quinta às 3 da tarde', { pick: { day: THU, time: '15:00' } }],
];

describe('ambiguousPick (H-141)', () => {
  it.each(FIRES)('fires: %s', (text) => {
    expect(ambiguousPick(scene(text))).toBe(true);
  });

  it.each(GUESSES)('fires on the live guess: %s %j', (text, extra) => {
    expect(ambiguousPick(scene(text, extra))).toBe(true);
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

describe('unseenPick (H-184)', () => {
  const fixed = ['Não passo informação de outras pessoas. Se quiser, vejo um horário para você.'];

  it('fires when no reply showed the time (a fixed answer replaced them), even if the hour was written', () => {
    expect(unseenPick(scene('Pode ser às 9h', { replies: fixed }))).toBe(true);
    expect(unseenPick(scene('Pode ser às 9h', { replies: ['Tenho às 10h.'] }))).toBe(true);
  });

  it('counts a time shown in words as shown (H-185)', () => {
    for (const shown of ['Tenho 9 da manhã.', 'Tenho às nove horas.', 'Tenho às 9 horas.'])
      expect(unseenPick(scene('Pode ser às 9h', { replies: [shown] }))).toBe(false);
  });

  it('stays quiet for a time shown at any point, a button, or no earlier reply', () => {
    expect(unseenPick(scene('Pode ser às 9h'))).toBe(false);
    expect(unseenPick(scene('Pode ser às 9h', { replies: ['Tenho 9h.', 'Qual prefere?'] }))).toBe(
      false,
    );
    expect(unseenPick(scene('9h', { replies: fixed, fromButton: true }))).toBe(false);
    expect(unseenPick(scene('9h', { replies: [] }))).toBe(false);
  });
});

describe('half hours and hours in words (H-193)', () => {
  const two = {
    offered: [
      { day: THU, time: '10:00' },
      { day: THU, time: '10:30' },
      { day: THU, time: '11:00' },
    ],
    lastReplyTimes: ['10:00', '10:30', '11:00'],
    replies: ['Tenho às 10h, 10h30 e 11h.'],
  };
  const pick = (time: string, text: string) =>
    ambiguousPick(scene(text, { ...two, pick: { day: THU, time } }));

  it('reads "e meia" as :30, not as the hour', () => {
    expect(pick('10:30', 'pode ser as 10 e meia')).toBe(false);
    expect(pick('10:00', 'pode ser as 10 e meia')).toBe(true);
    expect(pick('10:00', 'pode ser as 10')).toBe(false);
  });

  it('reads an hour in words, with or without accent', () => {
    expect(pick('11:00', 'pode ser as onze')).toBe(false);
    expect(pick('10:00', 'pode ser as onze')).toBe(true);
    expect(pick('10:30', 'pode ser as dez e meia')).toBe(false);
  });

  it('reads "umas tres da tarde" and "15:30h" as the time the person wrote', () => {
    expect(patientTimesIn('umas tres da tarde')).toEqual(['15:00']);
    expect(pick('15:30', 'às 15:30h')).toBe(false);
    expect(
      unseenPick(
        scene('às 15:30h', { pick: { day: THU, time: '15:30' }, replies: ['Tenho às 15h30.'] }),
      ),
    ).toBe(false);
  });
});

describe('day-only reply and waitlist request (H-203)', () => {
  const one = { lastReplyTimes: ['08:00'], offered: [{ day: THU, time: '08:00' }] };
  const at8 = (text: string) => scene(text, { ...one, pick: { day: THU, time: '08:00' } });

  it.each(['pod ser qinta', 'ah pode ser quinta sim pode ser quinta', 'quinta', 'sim, quinta'])(
    'a day with no time is not an acceptance: %s',
    (text) => {
      expect(dayOnlyReply(at8(text))).toBe(true);
    },
  );

  it.each([
    'sim',
    'pode',
    'pode marcar',
    'esse mesmo',
    '8h',
    'quinta às 8',
    'pode ser esse horário na quinta',
    'perfeito',
  ])('stays an acceptance: %s', (text) => {
    expect(dayOnlyReply(at8(text))).toBe(false);
  });

  it('does not judge a button tap', () => {
    expect(dayOnlyReply(scene('Quinta', { fromButton: true }))).toBe(false);
  });

  it.each([
    'ah pode sim pode me colocar na lista só sábado de manhã mesmo',
    'me coloca na lista de espera',
    'me avisa se abrir',
  ])('a waitlist request wins: %s', (text) => {
    expect(wantsWaitlist(at8(text))).toBe(true);
  });

  it.each(['sim', 'pode marcar', 'listo, pode marcar', 'pode marcar e me avisa o endereço'])(
    'no waitlist: %s',
    (text) => {
      expect(wantsWaitlist(at8(text))).toBe(false);
    },
  );
});
