import { HANDOFF_OFFER_MOVE, HANDOFF_PAID, ToolName, VisitNotice } from '@app/agent';
import { LateMove } from '@app/core';
import { AppointmentCreator, Autonomy, HandoffReason } from '@app/db';
import { afterAll, describe, expect, it } from 'vitest';
import { agentWith, conversation, db, scripted, turnOf } from './agent-fixtures.ts';
import { refusesMove } from './handoff-guard.ts';
import { saysPaid } from './payment-said.ts';

// H-310: three reasons the pilot got a conversation for nothing. Fictitious texts, no paid call.

afterAll(() => db.client.$disconnect());

/** The clock of agentWith is Monday 09:00; the visit is one hour later. */
const SOON = new Date('2027-01-04T13:00:00Z');
const OLD = new Date('2026-12-20T12:00:00Z');
const MASSAGE = 'Falaram que pistola de massagem no pescoço pode dar, tipo, um derrame. Já ouviu?';
const handoff = (motivo: string) => ({ tool: ToolName.handoff, input: { motivo } });

async function reply(
  says: string,
  {
    steps = [{ text: 'Certo.' }],
    judge,
    autonomy,
    lateMove,
  }: {
    steps?: Parameters<typeof scripted>[0];
    judge?: Record<string, number>;
    autonomy?: Autonomy;
    lateMove?: LateMove;
  } = {},
) {
  const scope = await conversation({ patientSays: says, ...(autonomy ? { autonomy } : {}) });
  if (lateMove) await bookedSoon(scope, lateMove);
  const { model, prompts } = scripted(steps);
  const out = await agentWith(model, { judge })(turnOf(scope, [says]));
  return { reply: out, prompts: JSON.stringify(prompts) };
}

async function bookedSoon(
  { tenantId, contactId }: { tenantId: string; contactId: string },
  lateMove: LateMove,
) {
  const businessProfile = { lateMove };
  await db.client.tenant.update({ where: { id: tenantId }, data: { businessProfile } });
  await db.withTenant(tenantId, async (tx) => {
    const { id: professionalId } = await tx.professional.findFirstOrThrow();
    const { id: serviceId } = await tx.service.findFirstOrThrow();
    const endsAt = new Date(SOON.getTime() + 3_600_000);
    const visit = { professionalId, serviceId, startsAt: SOON, endsAt, createdAt: OLD };
    const createdBy = AppointmentCreator.human;
    await tx.appointment.create({ data: { ...visit, tenantId, contactId, createdBy } });
  });
}

describe('what may cause a stroke, with nobody feeling it', () => {
  const sos = (out: Awaited<ReturnType<typeof reply>>) => out.reply?.urgent === true;

  it('goes on only when the judge clearly says it is no emergency', async () => {
    expect(sos(await reply(MASSAGE, { judge: { urgent: 0.05 } }))).toBe(false);
    expect(sos(await reply(MASSAGE, { judge: { urgent: 0.3 } }))).toBe(true);
  });

  it('judge down or the assistant off: the emergency answer, as before', async () => {
    expect(sos(await reply(MASSAGE))).toBe(true);
    const off = await reply(MASSAGE, { judge: { urgent: 0 }, autonomy: Autonomy.off });
    expect(sos(off)).toBe(true);
  });

  it('a real sign never waits for the judge', async () => {
    expect(sos(await reply('acho que tive um derrame', { judge: { urgent: 0 } }))).toBe(true);
  });
});

describe('says they paid', () => {
  it.each([
    ['Pix feito', true],
    ['Acabei de fazer, já paguei', true],
    ['te mandei o pix agora', true],
    ['mandei o pix', true],
    ['tá pago', true],
    ['ainda não paguei', false],
    ['não fiz o pix ainda', false],
    ['qual o valor do pix?', false],
    ['pago na hora', false],
  ])('%s', (text, expected) => {
    expect(saysPaid(text)).toBe(expected);
  });

  it('the handoff is sent back, and the professional is told', async () => {
    const steps = [handoff('paciente informou pagamento'), { text: 'Agradeço!' }];
    const out = await reply('Pix feito', { steps });
    expect(out.reply).toMatchObject({ handoff: false, visitNotice: VisitNotice.paid });
    expect(out.prompts).toContain(HANDOFF_PAID.erro);
  });

  it('a problem with the payment still goes, on the second call', async () => {
    const again = handoff('pagamento em dobro, pede devolução');
    const out = await reply('paguei duas vezes', { steps: [again, again, { text: 'Certo.' }] });
    expect(out.reply).toMatchObject({ handoff: true, handoffReason: HandoffReason.other });
  });
});

describe('cannot come, too late to cancel', () => {
  const says = 'Hoje não vou conseguir ir';
  const steps = () => [handoff('paciente não vai conseguir vir'), { text: 'Vamos trocar?' }];

  it('another time is offered first when the clinic moves late visits', async () => {
    const out = await reply(says, { steps: steps(), lateMove: LateMove.anyDay });
    expect(out.reply?.handoff).toBe(false);
    expect(out.prompts).toContain(HANDOFF_OFFER_MOVE.erro);
  });

  it('goes to the professional when the clinic does not', async () => {
    const out = await reply(says, { steps: steps(), lateMove: LateMove.no });
    expect(out.reply?.handoff).toBe(true);
  });

  it('insists on cancelling: goes to the professional even when the model does not pass it on', async () => {
    const wants = 'não quero outro horário, só cancelar';
    const text = 'O prazo para cancelar já passou.';
    const out = await reply(wants, { steps: [{ text }], lateMove: LateMove.anyDay });
    expect(out.reply).toMatchObject({ handoff: true, handoffReason: HandoffReason.agenda });
  });

  it('a no to the times offered is a refusal; a first request is not', () => {
    expect(refusesMove('não, pode cancelar', 'Dá para trocar por amanhã às 9h. Serve?')).toBe(true);
    expect(refusesMove('preciso cancelar hoje', 'Oi!')).toBe(false);
    expect(refusesMove('amanhã às 9h serve', 'Dá para trocar por amanhã às 9h?')).toBe(false);
  });
});
