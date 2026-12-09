import { Autonomy, Plan } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { AgendaToolName } from './agenda-tools.ts';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

// Review fixes on the reply flow: consent beside urgency, one proposal per turn. Fake model.

afterAll(() => db.client.$disconnect());

const optOutAt = (scope: { tenantId: string; contactId: string }) =>
  db.withTenant(scope.tenantId, async (tx) => {
    const contact = await tx.contact.findUniqueOrThrow({ where: { id: scope.contactId } });
    return contact.optOutAt;
  });

async function withAppointment() {
  const scope = await conversation({
    autonomy: Autonomy.approve,
    answered: true,
    plan: Plan.agenda,
  });
  const { tenantId, contactId } = scope;
  const appointmentId = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.findFirstOrThrow();
    const startsAt = new Date('2027-01-05T12:00:00Z');
    const appointment = await tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
      },
    });
    return appointment.id;
  });
  return { scope, appointmentId };
}

describe('consent beside urgency', () => {
  it('records the opt-out even when an urgency word picks the reply', async () => {
    const scope = await conversation();
    const reply = await agentWith(scripted([]).model)(
      turnOf(scope, ['PARAR', 'to com dor no peito agora']),
    );
    expect(reply).toMatchObject({ urgent: true });
    expect(await optOutAt(scope)).not.toBeNull();
  });
});

describe('one effect proposal per turn (H-84)', () => {
  const cancel = (agendamento: string) => ({
    tool: AgendaToolName.cancel,
    input: { agendamento, confirmado: true },
  });
  const confirm = (agendamento: string) => ({
    tool: AgendaToolName.confirm,
    input: { agendamento },
  });

  it('keeps the first proposal and tells the model to do one action per turn', async () => {
    const { scope, appointmentId } = await withAppointment();
    const fake = scripted([confirm(appointmentId), cancel(appointmentId), { text: 'Já vou ver.' }]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['confirma e cancela']));
    expect(reply?.proposal).toMatchObject({ action: AgendaToolName.confirm });
  });

  it('starts each validator retry without the proposal of the failed attempt', async () => {
    const { scope, appointmentId } = await withAppointment();
    const fake = scripted([
      cancel(appointmentId),
      { text: '' },
      confirm(appointmentId),
      { text: 'Já vou confirmar.' },
    ]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['cancela ou confirma']));
    expect(reply?.proposal).toMatchObject({ action: AgendaToolName.confirm });
  });
});
