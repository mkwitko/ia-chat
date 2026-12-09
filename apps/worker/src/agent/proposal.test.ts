import { randomUUID } from 'node:crypto';
import { ActionKind, AFTER_BOOKING, factsFromToolOutputs } from '@app/ai';
import { executeProposal, loadCommitted, type Proposal } from '@app/agent';
import {
  AgendaError,
  AppointmentCreator,
  bookAppointment,
  createDb,
  joinWaitlist,
  JourneyEventKind,
  JourneyStage,
  Plan,
} from '@app/db';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { conversationTools, type ToolContext } from './tools.ts';

/** H-122: a contact with a name on file; booking never asks it again. */
const PATIENT_NAME = 'Paciente Fictício';

// H-84 with the database and no model: in approve mode the effect tools only propose; the
// approval runs the proposal through the guarded writes. And the state reads what committed.

const db = createDb(process.env.DATABASE_URL ?? '', { max: 4 });
afterAll(() => db.client.$disconnect());

const OFFER_TIME = new Date('2027-01-01T12:00:00Z');
const NEXT_TURN = new Date('2027-01-01T12:05:00Z');
const MONDAY_9 = '2027-01-04T09:00:00-03:00';
const TIMEZONE = 'America/Sao_Paulo';
const at = (time: string) => new Date(`1970-01-01T${time}:00Z`);

let base: Omit<ToolContext, 'now' | 'turnId' | 'effects'>;
let tenantId = '';

beforeEach(async () => {
  const tenant = await db.client.tenant.create({
    data: { name: 'Aprovação (fictício)', slug: `ap-${randomUUID()}`, plan: Plan.agenda },
  });
  tenantId = tenant.id;
  base = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.create({ data: { tenantId, name: 'Dr. Exemplo' } });
    await tx.availabilityRule.create({
      data: {
        tenantId,
        professionalId: professional.id,
        weekday: 1,
        startTime: at('09:00'),
        endTime: at('12:00'),
      },
    });
    await tx.service.create({
      data: { tenantId, name: 'Sessão', durationMinutes: 60, priceCents: 18_000 },
    });
    const channel = await tx.channel.create({ data: { tenantId, kind: 'cloud_api' } });
    const contact = await tx.contact.create({
      data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT_NAME },
    });
    const conversation = await tx.conversation.create({
      data: { tenantId, channelId: channel.id, contactId: contact.id },
    });
    return {
      db,
      tenantId,
      contactId: contact.id,
      conversationId: conversation.id,
      timezone: TIMEZONE,
      turnVersion: 0,
      health: () => Promise.resolve(false),
    };
  });
});

type Execute = (input: object, options: object) => Promise<unknown>;

async function call(
  name: string,
  input: object,
  { now, proposeOnly = false }: { now: Date; proposeOnly?: boolean },
) {
  const effects: ToolContext['effects'] = { handoff: false };
  const context = { ...base, now, turnId: randomUUID(), effects, proposeOnly };
  const execute = conversationTools(context, { plan: Plan.agenda })[name]?.execute as
    Execute | undefined;
  if (!execute) throw new Error(`no tool ${name}`);
  const output = await execute(input, { toolCallId: 'call', messages: [], context: {} });
  return { output, effects };
}

const bookInput = {
  servico: 'Sessão',
  inicio: MONDAY_9,
  nome_paciente: PATIENT_NAME,
  confirmado: true,
};
const appointments = () => db.withTenant(tenantId, (tx) => tx.appointment.findMany());

async function proposedBooking(): Promise<Proposal> {
  await call(
    AgendaToolName.availability,
    { servico: 'sessao', a_partir_de: '2027-01-01' },
    { now: OFFER_TIME },
  );
  const { output, effects } = await call(AgendaToolName.book, bookInput, {
    now: NEXT_TURN,
    proposeOnly: true,
  });
  expect((output as { proposta: string }).proposta).toContain('agendar Sessão');
  // H-118: the side request is passed on after a proposal too, not only after a real booking.
  expect(output).toHaveProperty('proximo_passo', AFTER_BOOKING);
  // The reply may not claim the booking: a proposal is not a fact.
  const facts = factsFromToolOutputs([{ tool: AgendaToolName.book, output }]);
  expect(facts.actions).not.toContain(ActionKind.booked);
  if (!effects.proposal) throw new Error('no proposal');
  return effects.proposal;
}

const scope = (version = 0) => {
  const { db: client, tenantId: tenant, contactId, conversationId } = base;
  return { db: client, tenantId: tenant, contactId, conversationId, version, now: NEXT_TURN };
};

describe('approve mode (H-84)', () => {
  it('the tool writes nothing; the approval books once, even approved twice', async () => {
    const proposal = await proposedBooking();
    expect(await appointments()).toHaveLength(0);
    const first = await executeProposal(scope(), proposal);
    expect(first).toEqual({ ok: true, messages: [expect.stringMatching(/^Agendado: Sessão/)] });
    expect(await executeProposal(scope(), proposal)).toMatchObject({ ok: true });
    expect(await appointments()).toMatchObject([{ createdBy: AppointmentCreator.ai }]);
  });

  it('JOR-02: offered slots, then the proposal and the approval move the journey', async () => {
    const proposal = await proposedBooking();
    const journey = () =>
      db.withTenant(tenantId, async (tx) => ({
        kinds: (await tx.journeyEvent.findMany({ orderBy: { id: 'asc' } })).map((e) => e.kind),
        stage: (await tx.conversation.findFirstOrThrow()).journeyStage,
      }));
    expect(await journey()).toEqual({
      kinds: [JourneyEventKind.slots_offered, JourneyEventKind.booking_started],
      stage: JourneyStage.booking_started,
    });
    await executeProposal(scope(), proposal);
    expect((await journey()).stage).toBe(JourneyStage.booked);
  });

  it('sends the Pix code once: an approval replay does not return it again', async () => {
    await db.withTenant(tenantId, async (tx) => {
      await tx.service.updateMany({ data: { depositCents: 5_000 } });
      await tx.depositSettings.create({
        data: { tenantId, pixKey: 'pix@exemplo.com', receiverName: 'Clinica', city: 'Sao Paulo' },
      });
    });
    const proposal = await proposedBooking();
    const first = await executeProposal(scope(), proposal);
    expect(first).toMatchObject({ ok: true, messages: [expect.any(String), expect.any(String)] });
    const replay = await executeProposal(scope(), proposal);
    expect(replay).toMatchObject({ ok: true, messages: [expect.any(String)] });
  });

  it('a turn that moved on (new patient message) books nothing', async () => {
    const proposal = await proposedBooking();
    await db.withTenant(tenantId, (tx) =>
      tx.conversation.update({ where: { id: base.conversationId }, data: { turnVersion: 1 } }),
    );
    expect(await executeProposal(scope(), proposal)).toEqual({
      ok: false,
      error: AgendaError.turnChanged,
    });
    expect(await appointments()).toHaveLength(0);
  });

  it('a slot taken in the meantime is refused, so the draft is not sent', async () => {
    const proposal = await proposedBooking();
    const other = await db.withTenant(tenantId, (tx) =>
      tx.contact.create({ data: { tenantId, bsuid: `BR.${randomUUID()}`, name: PATIENT_NAME } }),
    );
    const services = await db.withTenant(tenantId, (tx) => tx.service.findMany());
    await bookAppointment(db, {
      tenantId,
      contactId: other.id,
      serviceId: services[0]?.id ?? '',
      startsAt: new Date(MONDAY_9),
      key: 'painel:outro',
      createdBy: AppointmentCreator.human,
      now: NEXT_TURN,
    });
    expect(await executeProposal(scope(), proposal)).toEqual({
      ok: false,
      error: AgendaError.slotTaken,
    });
  });
});

describe('committed state (orphan effects)', () => {
  it('a booking whose reply was discarded still shows in the next turn', async () => {
    await executeProposal(scope(), await proposedBooking());
    const committed = await db.withTenant(tenantId, (tx) =>
      loadCommitted(tx, { ...base, since: null, now: NEXT_TURN, timezone: TIMEZONE }),
    );
    expect(committed.appointments).toEqual([
      expect.stringMatching(/^Sessão, .*09:00 \(agendado\) — agendamento: [0-9a-f-]{36}$/),
    ]);
    expect(committed.done).toEqual([
      expect.stringContaining('Agendamento feito nesta conversa: Sessão'),
    ]);
    const later = await db.withTenant(tenantId, (tx) =>
      loadCommitted(tx, {
        ...base,
        since: new Date('2099-01-01'),
        now: NEXT_TURN,
        timezone: TIMEZONE,
      }),
    );
    expect(later.done).toEqual([]);
  });

  it('shows the latest offer, so a later turn can book a slot the tool offered', async () => {
    const query = { servico: 'Sessão', a_partir_de: '2027-01-04' };
    await call(AgendaToolName.availability, query, { now: OFFER_TIME });
    const committed = await db.withTenant(tenantId, (tx) =>
      loadCommitted(tx, { ...base, since: null, now: NEXT_TURN, timezone: TIMEZONE }),
    );
    expect(committed.offers).toContainEqual(expect.stringMatching(/^Sessão, .*09:00$/));
  });

  // H-91 (lab daily run 1): without it the next turn took its own "cancelei" back.
  it('a cancellation in this conversation shows in the next turn', async () => {
    const services = await db.withTenant(tenantId, (tx) => tx.service.findMany());
    const booked = await bookAppointment(db, {
      tenantId,
      contactId: base.contactId,
      serviceId: services[0]?.id ?? '',
      startsAt: new Date(MONDAY_9),
      key: 'painel:cancelar',
      createdBy: AppointmentCreator.human,
      now: OFFER_TIME,
    });
    if (!booked.ok) throw new Error('booking failed');
    const cancel = { agendamento: booked.value.id, confirmado: true };
    await call(AgendaToolName.cancel, cancel, { now: OFFER_TIME });
    const committed = await db.withTenant(tenantId, (tx) =>
      loadCommitted(tx, { ...base, since: null, now: NEXT_TURN, timezone: TIMEZONE }),
    );
    expect(committed.appointments).toEqual([]);
    expect(committed.done).toEqual([
      expect.stringMatching(/^Cancelamento feito nesta conversa: Sessão, .*09:00 \(cancelado\)$/),
    ]);
  });

  // H-95 (lab batch 6, sabado-lotado): without it the next turn said it had not done it.
  it('a waitlist entry made in this conversation shows in the next turn', async () => {
    const services = await db.withTenant(tenantId, (tx) => tx.service.findMany());
    await joinWaitlist(db, {
      tenantId,
      contactId: base.contactId,
      serviceId: services[0]?.id ?? '',
      windowStart: new Date('2027-01-09T03:00:00Z'),
      windowEnd: new Date('2027-01-10T03:00:00Z'),
    });
    const committed = await db.withTenant(tenantId, (tx) =>
      loadCommitted(tx, { ...base, since: null, now: NEXT_TURN, timezone: TIMEZONE }),
    );
    expect(committed.done).toEqual([
      'Entrada na lista de espera feita nesta conversa (continua valendo): Sessão, de 09/01 a 09/01',
    ]);
  });
});
