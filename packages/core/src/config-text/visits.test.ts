import { describe, expect, it } from 'vitest';
import { describeChange, type Described } from './describe.ts';
import { BLANK_CHANGE, BLANK_CLIENT, EMPTY_ACCOUNT, PROFESSIONAL_ID } from './fixture.ts';
import type { Raw } from './model.ts';
import { requestFor, type ApiRequest } from './requests.ts';
import type { ConfigState, VisitRef } from './state.ts';
import { settle, visitPlans } from './visit-changes.ts';
import { bookedLists, lookDays, MAX_LOOK_DAYS } from './visit-look.ts';

const SERVICE = '11111111-1111-4111-8111-111111111111';
const ANA = '22222222-2222-4222-8222-222222222222';
const CARLOS = '33333333-3333-4333-8333-333333333333';
const id = (last: number) => `44444444-4444-4444-8444-44444444444${String(last)}`;
const TODAY = EMPTY_ACCOUNT.today; // Monday
const FRIDAY = '2027-01-08';

const visit = (last: number, more: Partial<VisitRef>): VisitRef => ({
  id: id(last),
  contactId: ANA,
  who: 'Ana Fictícia',
  attendee: false,
  serviceId: SERVICE,
  service: 'Sessão',
  professionalId: PROFESSIONAL_ID,
  day: FRIDAY,
  time: '15:00',
  started: false,
  status: 'scheduled',
  ...more,
});
const client = (contactId: string, name: string) => ({
  ...BLANK_CLIENT,
  id: contactId,
  name,
  phone: '+5511900001111',
});
const state: ConfigState = {
  ...EMPTY_ACCOUNT,
  services: [
    { id: SERVICE, name: 'Sessão', durationMinutes: 40, priceCents: 1, visibleToPatient: true },
  ],
  clients: [client(ANA, 'Ana Fictícia'), client(CARLOS, 'Carlos Exemplo')],
  visits: [
    visit(1, { day: TODAY, time: '08:00', started: true }),
    visit(2, {}),
    visit(3, {
      contactId: CARLOS,
      who: 'Bia (marcado por Carlos Exemplo)',
      attendee: true,
      time: '16:00',
    }),
  ],
};
const FREE = [
  { startsAt: '2027-01-08T13:00:00.000Z', time: '10:00', professionalId: PROFESSIONAL_ID },
];

type Asked = Omit<Partial<Raw>, 'clients'> & Pick<Raw, 'kind'> & { clients?: readonly string[] };
type Shown = Partial<Described> & { note?: string; request?: ApiRequest | null };
const ask = (text: string, raw: Asked, now = state): Shown[] =>
  visitPlans([{ ...BLANK_CHANGE, ...raw, clients: [...(raw.clients ?? [])] }], {
    text,
    state: now,
  }).map((one) => {
    const done = 'want' in one ? settle(one.want, FREE) : one;
    if ('note' in done) return { note: done.note };
    return { ...describeChange(done.change, now), request: requestFor(done.change, now) };
  });

describe('the agenda from the chat (H-287)', () => {
  it('books only a time the agenda has free, and says the person is told', () => {
    const asked = { kind: 'visit_book', clients: ['Ana'], toDay: FRIDAY } as const;
    const [card] = ask('marca a ana', { ...asked, toTime: '10:00' });
    expect(card).toMatchObject({
      title: 'Marcar Ana Fictícia (final 1111)',
      after: 'sexta, 08/01/2027 às 10:00, Sessão. A confirmação vai pelo WhatsApp',
      request: {
        url: '/api/agenda/appointments',
        payload: { contactId: ANA, startsAt: FREE[0]?.startsAt, serviceId: SERVICE },
      },
    });
    const [taken] = ask('marca a ana', { ...asked, toTime: '15:00' });
    expect(taken?.note).toBe(
      '15:00 não está livre em sexta, 08/01/2027. Horários livres em sexta, 08/01/2027: 10:00. Qual deles?',
    );
  });

  it('someone new needs the phone the owner wrote', () => {
    const asked = {
      kind: 'visit_book',
      clients: ['Carla'],
      toDay: FRIDAY,
      toTime: '10:00',
    } as const;
    expect(ask('marca a carla', asked)[0]?.note).toContain('telefone');
    const newPhone = '11900008888';
    expect(ask('marca a carla', { ...asked, newPhone })[0]?.note).toContain('telefone');
    const said = 'marca a carla (11) 90000-8888';
    expect(ask(said, asked)[0]?.request).toMatchObject({
      payload: { newPatient: { phone: newPhone } },
    });
    expect(ask(`${said} ou 11 90000-7777`, asked)[0]?.note).toContain('telefone');
    const [card] = ask(said, { ...asked, newPhone });
    expect(card?.request).toMatchObject({
      payload: { newPatient: { name: 'Carla', phone: newPhone } },
    });
  });

  it('a past day is refused; who asked for no messages is not promised one', () => {
    const past = { kind: 'visit_book', clients: ['Ana'], toDay: '2027-01-01' } as const;
    expect(ask('marca a ana', past)[0]?.note).toContain('Para que dia');
    const silent = { ...state, clients: [{ ...client(ANA, 'Ana Fictícia'), optedOut: true }] };
    const booked = { ...past, toDay: FRIDAY, toTime: '10:00' };
    expect(ask('marca a ana', booked, silent)[0]?.after).toContain('avise você');
  });

  it('moves the appointment ahead, on the same day when only the time changes', () => {
    const [card] = ask('passa a ana para 10h', {
      kind: 'visit_move',
      clients: ['Ana'],
      toTime: '10:00',
    });
    expect(card).toMatchObject({ before: 'sexta, 08/01/2027 às 15:00, Sessão' });
    expect(card?.request?.url).toBe(`/api/agenda/appointments/${id(2)}/reschedule`);
  });

  it('cancels by name, by who comes, or the whole day, and says nobody is told', () => {
    const [ana] = ask('cancela a ana', { kind: 'visit_cancel', clients: ['Ana'] });
    expect(ana?.after).toContain('não é avisada');
    const [bia] = ask('cancela a bia', { kind: 'visit_cancel', clients: ['Bia'] });
    expect(bia?.request?.url).toContain(id(3));
    expect(ask('cancela sexta', { kind: 'visit_cancel', fromDay: FRIDAY })).toHaveLength(2);
    expect(ask('cancela', { kind: 'visit_cancel' })[0]?.note).toContain('De quem');
  });

  it('two appointments of the same person are a question', () => {
    const two = { ...state, visits: [...state.visits, visit(4, { day: '2027-01-09' })] };
    const raw = { kind: 'visit_cancel', clients: ['Ana'] } as const;
    expect(ask('cancela a ana', raw, two)[0]?.note).toContain('mais de um atendimento');
    expect(ask('a ana', { ...raw, fromDay: FRIDAY }, two)[0]?.request?.url).toContain(id(2));
  });

  it('marks only what already started, and a mark can be corrected', () => {
    const raw = { kind: 'visit_mark', clients: ['Ana'], enabled: false } as const;
    const [card] = ask('a ana faltou', raw);
    expect(card).toMatchObject({ before: 'sem marcação', after: 'faltou' });
    expect(card?.request?.url).toContain(id(1));
    const done = { ...state, visits: [visit(1, { started: true, status: 'no_show' })] };
    expect(ask('a ana veio', { ...raw, enabled: true }, done)[0]).toMatchObject({
      before: 'faltou',
      after: 'compareceu',
    });
  });

  it('takes someone off the waitlist', () => {
    const waitlist = [{ id: id(9), contactId: ANA, who: 'Ana Fictícia', service: 'Sessão' }];
    const raw = { kind: 'waitlist_leave', clients: ['Ana'] } as const;
    expect(ask('tira a ana', raw, { ...state, waitlist })[0]?.request?.method).toBe('DELETE');
    expect(ask('tira a ana', raw)[0]?.note).toContain('não está na lista');
  });

  it('shows the days asked, a week at most', () => {
    const [day] = bookedLists([FRIDAY], state);
    expect(day?.lines).toEqual([
      '15:00 · Ana Fictícia · Sessão',
      '16:00 · Bia (marcado por Carlos Exemplo) · Sessão',
    ]);
    const far = { at: 'free', fromDay: TODAY, toDay: '2027-12-31', serviceId: null } as const;
    expect(lookDays(far)).toHaveLength(MAX_LOOK_DAYS);
  });
});
