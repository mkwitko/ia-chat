import { AppointmentStatus, type Tx } from '@app/db';
import type { Range } from '../period.ts';

// Clínica, "Relatório por profissional": the agenda numbers of Resultados split by who serves.
// Same rules as the totals: bookings made in the period (a remarcação apart), attendance of
// appointments held in it. Empty with a single professional (the totals already say it all).

const MIN_TEAM = 2;

export interface ProfessionalResult {
  id: string;
  name: string;
  booked: number;
  attended: number;
  noShow: number;
}

type Counted = { professionalId: string; _count: number }[];

const countOf = (rows: Counted, id: string) =>
  rows.find((row) => row.professionalId === id)?._count ?? 0;

export async function resultsByProfessional(tx: Tx, range: Range): Promise<ProfessionalResult[]> {
  const team = await tx.professional.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true },
  });
  if (team.length < MIN_TEAM) return [];
  const within = { gte: range.start, lt: range.end };
  const by = ['professionalId'] as const;
  const [booked, attended, noShow] = await Promise.all([
    tx.appointment.groupBy({
      by,
      where: { createdAt: within, rescheduledFromId: null },
      _count: true,
    }),
    tx.appointment.groupBy({
      by,
      where: { startsAt: within, status: AppointmentStatus.completed },
      _count: true,
    }),
    tx.appointment.groupBy({
      by,
      where: { startsAt: within, status: AppointmentStatus.no_show },
      _count: true,
    }),
  ]);
  return team.map(({ id, name }) => ({
    id,
    name,
    booked: countOf(booked, id),
    attended: countOf(attended, id),
    noShow: countOf(noShow, id),
  }));
}
