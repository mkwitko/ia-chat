import type { AppointmentView } from './types.ts';

export function toView(row: {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: string;
  people: number;
  calendarSync: AppointmentView['calendarSync'];
  service: { name: string };
  professional?: { name: string };
}): AppointmentView {
  return {
    id: row.id,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    serviceName: row.service.name,
    professionalName: row.professional?.name,
    status: row.status,
    people: row.people,
    calendarSync: row.calendarSync,
  };
}
