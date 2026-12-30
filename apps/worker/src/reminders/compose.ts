import {
  AutoMessageKind,
  type AutoMessageValues,
  ReminderButton,
  firstName,
  ONE_PERSON,
  PlannedKind,
  readAutoMessages,
  renderAutoMessage,
  renderTemplate,
  templateFor,
  templateParams,
  withPeople,
  ownTextFor,
  skipsArrival,
} from '@app/core';
import { AppointmentStatus, ScheduledMessageKind, resolveTemplate, type Tx } from '@app/db';
import type { Message } from './deliver.ts';
import { isReturning } from './returning.ts';

type Appointment = NonNullable<Message['appointment']>;

const PLANNED_KIND: Partial<Record<ScheduledMessageKind, PlannedKind>> = {
  [ScheduledMessageKind.confirmation]: PlannedKind.confirmation,
  [ScheduledMessageKind.risk_reminder]: PlannedKind.riskReminder,
};

const AUTO_KIND: Record<PlannedKind, (sequence: number) => AutoMessageKind> = {
  [PlannedKind.confirmation]: () => AutoMessageKind.confirmation,
  [PlannedKind.riskReminder]: () => AutoMessageKind.riskReminder,
  [PlannedKind.reminder]: (sequence) =>
    sequence === 0 ? AutoMessageKind.reminder : AutoMessageKind.reminderNear,
};

/** H-212: reminders that ask for an answer carry the two quick-reply buttons inside the window. */
const ASKS_ANSWER: ReadonlySet<AutoMessageKind> = new Set([
  AutoMessageKind.reminder,
  AutoMessageKind.riskReminder,
]);
const ANSWER_BUTTONS = [ReminderButton.confirm, ReminderButton.reschedule] as const;

interface ComposeInput {
  message: Message;
  appointment: Appointment;
  now: Date;
  /** H-106: the Recursos switch, which only picks the template version outside the window. */
  templateButtons: boolean;
  /** The official channel: inside the window the reminder goes with buttons (H-212). */
  official: boolean;
}

/** H-262: who already confirmed is reminded, not asked again (the paid template has one text). */
const kindOf = (planned: PlannedKind, { message, appointment }: ComposeInput): AutoMessageKind =>
  planned === PlannedKind.reminder && appointment.status === AppointmentStatus.confirmed
    ? AutoMessageKind.reminderNear
    : AUTO_KIND[planned](message.sequence);

/** The two versions of the message, read now so a changed address or time is never stale. */
export async function compose(tx: Tx, input: ComposeInput) {
  const { message, templateButtons, official } = input;
  const planned = PLANNED_KIND[message.kind] ?? PlannedKind.reminder;
  const choice = templateFor(planned, message.sequence, templateButtons);
  const kind = kindOf(planned, input);
  const buttons = official && ASKS_ANSWER.has(kind);
  const { reader, values, params } = await factsOf(tx, input, planned);
  const windowText = renderAutoMessage({
    kind,
    custom: ownTextFor({ kind, ...reader }),
    values: values.inside,
    buttons,
  });
  // H-214: outside the window, the tenant's approved version of the template (else the default).
  const sent = await resolveTemplate(tx, {
    template: choice.template,
    params,
    values: values.outside,
  });
  return {
    ...choice,
    template: sent.template,
    params: sent.params,
    windowText,
    windowButtons: buttons ? ANSWER_BUTTONS : undefined,
    templateText: renderTemplate(sent.template, sent.params),
  };
}

async function factsOf(tx: Tx, input: ComposeInput, planned: PlannedKind) {
  const { message, appointment, now } = input;
  const [tenant, contact] = await Promise.all([
    tx.tenant.findUniqueOrThrow({
      where: { id: message.tenantId },
      select: { timezone: true, name: true, autoMessages: true },
    }),
    tx.contact.findUniqueOrThrow({
      where: { id: message.contactId },
      select: { name: true, returningClient: true },
    }),
  ]);
  const address = appointment.location?.address;
  const place = [address, appointment.location?.arrivalInstructions].filter(Boolean).join('. ');
  // H-281: who is already a client can have another text, without how to arrive.
  const reader = {
    stored: readAutoMessages(tenant.autoMessages),
    returning: await isReturning(tx, { appointment, marked: contact.returningClient, now }),
  };
  const direct = skipsArrival({ kind: AUTO_KIND[planned](message.sequence), ...reader });
  const params = templateParams({
    serviceName: serviceLabel(appointment),
    startsAt: appointment.startsAt,
    timezone: tenant.timezone,
    address: direct ? address : place,
  });
  const outside = {
    ...valuesOf({ params, contactName: contact.name, business: tenant.name }),
    endereco: address,
  };
  return { reader, params, values: { outside, inside: { ...outside, local: place } } };
}

/** H-155: "Avaliação (para Ana)" when the appointment is for someone else. */
function serviceLabel({ service, attendeeName, people }: Appointment): string {
  if (people > ONE_PERSON) return withPeople(service.name, people);
  return attendeeName ? `${service.name} (para ${firstName(attendeeName)})` : service.name;
}

function valuesOf(input: {
  params: string[];
  contactName: string | null;
  business: string;
}): AutoMessageValues {
  const [service, date, time, place] = input.params;
  return {
    nome: input.contactName ? firstName(input.contactName) : null,
    servico: service,
    data: date,
    hora: time,
    local: place,
    consultorio: input.business,
  };
}
