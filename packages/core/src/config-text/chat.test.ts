import { describe, expect, it } from 'vitest';
import { FixTarget, SetupIssueCode, Severity } from '../setup-check/setup-check.ts';
import { DEFAULT_ANSWERS } from '../tone/tone.ts';
import { ChangeKind, PlaceField, ToneField, type Change } from './change.ts';
import { replyIsBacked } from './chat-guard.ts';
import { describeChange } from './describe.ts';
import { configGaps } from './gaps.ts';
import { acceptChanges, type Raw } from './model.ts';
import { minutesInText } from './numbers.ts';
import { requestFor } from './requests.ts';
import type { ConfigState } from './state.ts';

// H-276: what the settings chat may say and change. Fictitious data.

const STATE: ConfigState = {
  today: '2027-01-04',
  services: [],
  rules: [],
  knowledge: [],
  profile: { name: 'Consultório Exemplo', cancelNoticeMinutes: 120, businessProfile: {} },
  nearVisits: false,
  place: null,
  tone: { professionalName: 'Dr. Exemplo', answers: DEFAULT_ANSWERS, examples: ['oi'] },
};
const WITH_PLACE: ConfigState = {
  ...STATE,
  place: { address: 'Rua Um, 10', arrivalInstructions: null },
};
const accept = (text: string, change: Partial<Raw> & Pick<Raw, 'kind'>, state = STATE) =>
  acceptChanges([{ ...BLANK, ...change }], { text, state })?.[0] ?? null;
const BLANK: Omit<Raw, 'kind'> = {
  weekday: null,
  windows: null,
  serviceId: null,
  priceCents: null,
  durationMinutes: null,
  fromDay: null,
  toDay: null,
  fromTime: null,
  toTime: null,
  reason: null,
  knowledgeId: null,
  question: null,
  answer: null,
  profileField: null,
  profileValue: null,
  serviceName: null,
  placeField: null,
  placeValue: null,
  enabled: null,
  toneField: null,
  toneValue: null,
};

describe('replyIsBacked', () => {
  const known = 'Sessão, 40 min, R$ 250,00 id 33333333-3333-4333-8333-333333333777';
  it.each([
    ['A sessão custa R$ 250,00 e dura 40 min.', true],
    ['Que tal R$ 300?', false],
    ['O código é 777.', false],
    ['Pronto, mudei o preço.', false],
    ['Já atualizei para você.', false],
    ['Confira e toque em Aplicar.', true],
  ])('%s -> %s', (reply, backed) => {
    expect(replyIsBacked(reply, known)).toBe(backed);
  });
});

describe('minutesInText', () => {
  it.each([
    [1440, 'avisar com 24 horas', true],
    [1440, 'um dia antes', true],
    [2880, '2 dias antes', true],
    [60, 'dura uma hora', true],
    [60, 'dura uma hora e meia', false],
    [90, 'dura 1h30', true],
    [30, 'meia hora', true],
    [50, 'uns 50 minutos', true],
    [45, 'dura uma hora', false],
  ])('%i in "%s" -> %s', (minutes, text, backed) => {
    expect(minutesInText(minutes, text)).toBe(backed);
  });
});

describe('the kinds the chat added', () => {
  it('a new service needs a name, a price and a duration, all said by the owner', () => {
    const service = {
      kind: ChangeKind.serviceAdd,
      serviceName: 'Avaliação',
      priceCents: 25_000,
      durationMinutes: 60,
    };
    const change = accept('avaliação, 250 reais, uma hora', service);
    expect(change && requestFor(change, STATE)).toMatchObject({
      method: 'POST',
      url: '/api/services',
      payload: { name: 'Avaliação', priceCents: 25_000, durationMinutes: 60 },
    });
    expect(accept('avaliação, 250 reais', service)).toBeNull();
    expect(accept('avaliação, 250', { ...service, durationMinutes: null })).toBeNull();
  });

  it('an address number must be the owner own; arrival needs an address and keeps it', () => {
    const address = { kind: ChangeKind.place, placeField: PlaceField.address };
    expect(accept('rua dois 20', { ...address, placeValue: 'Rua Dois, 20' })).not.toBeNull();
    expect(accept('rua dois', { ...address, placeValue: 'Rua Dois, 20' })).toBeNull();
    const arrival = {
      kind: ChangeKind.place,
      placeField: PlaceField.arrival,
      placeValue: 'Toque a campainha.',
    };
    expect(accept('toque a campainha', arrival)).toBeNull();
    const change = accept('toque a campainha', arrival, WITH_PLACE);
    expect(change && requestFor(change, WITH_PLACE)?.payload).toEqual({
      address: 'Rua Um, 10',
      arrivalInstructions: 'Toque a campainha.',
    });
  });

  it('tone: a closed answer or the owner words, the rest of the answers kept', () => {
    const tone = { kind: ChangeKind.tone, toneField: ToneField.emoji };
    expect(accept('pode usar emoji', { ...tone, toneValue: 'demais' })).toBeNull();
    const change = accept('pode usar emoji', { ...tone, toneValue: 'sometimes' });
    expect(change && describeChange(change, STATE)).toEqual({
      title: 'Emojis',
      before: 'nunca',
      after: 'de vez em quando',
    });
    expect(change && requestFor(change, STATE)?.payload).toEqual({
      professionalName: 'Dr. Exemplo',
      answers: { ...DEFAULT_ANSWERS, emoji: 'sometimes' },
      examples: ['oi'],
    });
    const never = { ...tone, toneField: ToneField.neverWord, toneValue: 'querido' };
    expect(accept('não chama ninguém de querido', never)).not.toBeNull();
    expect(accept('não seja tão íntimo', never)).toBeNull();
  });

  it('near visits is on or off', () => {
    const change: Change = { kind: ChangeKind.nearVisits, enabled: true };
    expect(describeChange(change, STATE)).toMatchObject({ before: 'desligado', after: 'ligado' });
    expect(requestFor(change, STATE)?.url).toBe('/api/agenda/near-visits');
  });
});

describe('configGaps', () => {
  const hours = {
    code: SetupIssueCode.hoursMissing,
    severity: Severity.blocker,
    text: 'Defina os horários.',
    fix: FixTarget.hours,
  };
  const calendar = {
    code: SetupIssueCode.calendarError,
    severity: Severity.warning,
    text: 'Reconecte o Google.',
    fix: FixTarget.calendar,
  };

  const whatsapp = { ...hours, code: SetupIssueCode.whatsappMissing, fix: FixTarget.whatsapp };

  it('what a message settles first, blockers before the rest; then what only a screen fixes', () => {
    const gaps = configGaps([calendar, whatsapp, hours], STATE);
    expect(gaps.map((gap) => gap.link.label)).toEqual([
      'Horários de atendimento',
      'Endereço',
      'WhatsApp',
      'Google Agenda',
    ]);
    expect(gaps.map((gap) => Boolean(gap.ask))).toEqual([true, true, false, false]);
  });

  it('no address asked when there is one, or when all the work is online', () => {
    expect(configGaps([], WITH_PLACE)).toEqual([]);
    const businessProfile = { serviceFormats: ['online'] };
    expect(configGaps([], { ...STATE, profile: { ...STATE.profile, businessProfile } })).toEqual(
      [],
    );
  });
});
