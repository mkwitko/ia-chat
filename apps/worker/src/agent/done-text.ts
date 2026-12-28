import { AgendaToolName } from '@app/agent';
import { templateParams, withPeople } from '@app/core';
import type { AppointmentView } from '@app/db';

// H-248: the agenda write commits before the reply is checked. When the reply is blocked (or the
// turn runs out of budget), the person still has to know: this sentence comes from the row.

const VERB: Readonly<Record<string, string>> = {
  [AgendaToolName.book]: 'ficou agendado para',
  [AgendaToolName.reschedule]: 'foi remarcado para',
  [AgendaToolName.cancel]: 'foi cancelado. Era em',
  [AgendaToolName.confirm]: 'está confirmado para',
};

export function doneText(
  tool: string,
  { serviceName: name, startsAt, people }: AppointmentView,
  timezone: string,
): string | undefined {
  const verb = VERB[tool];
  const serviceName = withPeople(name, people);
  const [service = '', date = '', time = ''] = templateParams({ serviceName, startsAt, timezone });
  return verb && `Prontinho! Seu horário de ${service} ${verb} ${date} às ${time}.`;
}
