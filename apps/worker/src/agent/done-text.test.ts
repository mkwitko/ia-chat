import { AgendaToolName } from '@app/agent';
import { AppointmentCreator } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';

afterAll(() => db.client.$disconnect());

const START = '2027-01-07T13:00:00Z';
const HOUR_MS = 3_600_000;
const INVENTED = { text: 'A avaliação custa R$ 150,00.' };
const DONE = 'Prontinho! Seu horário de Avaliação está confirmado para 07/01/2027 às 10:00.';

async function withAppointment() {
  const scope = await conversation({ answered: true, patientSays: 'confirmo' });
  const { tenantId, contactId } = scope;
  const { id } = await db.withTenant(tenantId, async (tx) => {
    const professional = await tx.professional.findFirstOrThrow();
    const service = await tx.service.findFirstOrThrow();
    return tx.appointment.create({
      data: {
        tenantId,
        contactId,
        professionalId: professional.id,
        serviceId: service.id,
        startsAt: new Date(START),
        endsAt: new Date(new Date(START).getTime() + HOUR_MS),
        createdBy: AppointmentCreator.human,
      },
    });
  });
  return { scope, confirm: { tool: AgendaToolName.confirm, input: { agendamento: id } } };
}

describe('the agenda changed and the reply was blocked (H-248)', () => {
  it('tells the person what was done, from the row, and keeps the assistant on', async () => {
    const { scope, confirm } = await withAppointment();
    const fake = scripted([confirm, INVENTED, INVENTED]);
    const reply = await agentWith(fake.model)(turnOf(scope, ['confirmo']));
    expect(reply).toMatchObject({ text: DONE, handoff: false, validationBlocked: true });
  });

  it('says nothing was done when no tool wrote', async () => {
    const { scope } = await withAppointment();
    const reply = await agentWith(scripted([INVENTED, INVENTED]).model)(turnOf(scope, ['oi']));
    expect(reply).toMatchObject({ handoff: true });
    expect(reply?.text).not.toContain('Prontinho');
  });
});
