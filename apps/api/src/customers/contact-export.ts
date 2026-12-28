import {
  AppointmentStatus,
  ConsentKind,
  MessageAuthor,
  PatientChargeStatus,
  type Tx,
} from '@app/db';

// RF-60: everything the panel keeps about one person, as a text file anybody can open. The
// anamnesis (H-81) and the exam summary (H-53) never leave the client's page: the file says so.

const Label = {
  status: {
    [AppointmentStatus.scheduled]: 'marcado',
    [AppointmentStatus.confirmed]: 'confirmado',
    [AppointmentStatus.cancelled]: 'cancelado',
    [AppointmentStatus.completed]: 'compareceu',
    [AppointmentStatus.no_show]: 'faltou',
  } satisfies Record<AppointmentStatus, string>,
  charge: {
    [PatientChargeStatus.pending]: 'em aberto',
    [PatientChargeStatus.paid]: 'paga',
    [PatientChargeStatus.overdue]: 'vencida',
    [PatientChargeStatus.cancelled]: 'cancelada',
  } satisfies Record<PatientChargeStatus, string>,
  author: {
    [MessageAuthor.patient]: 'Cliente',
    [MessageAuthor.ai]: 'Assistente',
    [MessageAuthor.human]: 'Profissional',
    [MessageAuthor.system]: 'Mensagem automática',
  } satisfies Record<MessageAuthor, string>,
  consent: {
    [ConsentKind.opt_in]: 'aceitou receber mensagens',
    [ConsentKind.opt_out]: 'pediu para parar',
  } satisfies Record<ConsentKind, string>,
};
const NOT_HERE =
  'As respostas da anamnese e os resumos de exames, se existirem, ficam só na ficha do cliente no painel e não entram neste arquivo.';
const NO_TEXT = '[sem texto guardado]';
const EMPTY = 'Nada registrado.';
const ISO_DAY = 10;
const CENTS = 100;

const money = (cents: number) =>
  (cents / CENTS).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dayOf = (date: Date) => date.toISOString().slice(0, ISO_DAY).split('-').reverse().join('/');
const section = (title: string, lines: readonly string[]) =>
  [title.toUpperCase(), ...(lines.length > 0 ? lines : [EMPTY])].join('\n');

async function load(tx: Tx, contactId: string) {
  const where = { contactId };
  const oldest = { createdAt: 'asc' } as const;
  return {
    appointments: await tx.appointment.findMany({
      where,
      include: { service: { select: { name: true } } },
      orderBy: { startsAt: 'asc' },
    }),
    packages: await tx.clientPackage.findMany({ where, orderBy: oldest }),
    charges: await tx.patientCharge.findMany({ where, orderBy: oldest }),
    consent: await tx.consentEvent.findMany({ where, orderBy: oldest }),
    messages: await tx.message.findMany({ where: { conversation: where }, orderBy: oldest }),
  };
}

type Contact = NonNullable<Awaited<ReturnType<Tx['contact']['findUnique']>>>;

function recordLines(contact: Contact, at: (date: Date) => string): string[] {
  const fields: [string, string | null][] = [
    ['Nome', contact.name],
    ['Como prefere ser chamado', contact.callName],
    ['Já era cliente antes do sistema', contact.returningClient ? 'Sim' : null],
    ['Telefone', contact.phoneE164],
    ['E-mail', contact.email],
    ['CPF', contact.document],
    ['Nascimento', contact.birthDate && dayOf(contact.birthDate)],
    ['Etiquetas', contact.tags.join(', ')],
    ['Anotações do profissional', contact.notes],
    ['Cadastro criado em', at(contact.createdAt)],
  ];
  return fields.flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []));
}

/** null: unknown or already erased. */
export async function exportText(tx: Tx, tenantId: string, id: string): Promise<string | null> {
  const contact = await tx.contact.findUnique({ where: { id } });
  if (!contact || contact.erasedAt) return null;
  const { timezone, name } = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const format = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: timezone,
  });
  const at = (date: Date) => format.format(date);
  const { appointments, packages, charges, consent, messages } = await load(tx, id);
  return [
    `Dados guardados por ${name}, em ${at(new Date())}.`,
    section('Cadastro', recordLines(contact, at)),
    section(
      'Atendimentos',
      appointments.map((a) => `${at(a.startsAt)} - ${a.service.name} (${Label.status[a.status]})`),
    ),
    section(
      'Pacotes',
      packages.map((p) => `${dayOf(p.purchasedOn)} - ${p.name}, ${money(p.priceCents)}`),
    ),
    section(
      'Cobranças',
      charges.map(
        (c) => `${dayOf(c.dueDate)} - ${money(c.amountCents)} (${Label.charge[c.status]})`,
      ),
    ),
    section(
      'Consentimento',
      consent.map((c) => `${at(c.createdAt)} - ${Label.consent[c.kind]}`),
    ),
    section(
      'Mensagens',
      messages.map((m) => `${at(m.createdAt)} - ${Label.author[m.author]}: ${m.text ?? NO_TEXT}`),
    ),
    NOT_HERE,
  ].join('\n\n');
}
