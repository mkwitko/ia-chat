import type { Tx } from '../index.ts';
import { bookingsBySource, emptySlotsNextWeek, occupancyByDayPeriod } from './agenda-sql.ts';
import { InsightQuery, type InsightAnswer, type InsightInput } from './catalog.ts';
import { abandonmentByStage, conversionByStage, leadsByService } from './journey-sql.ts';
import { awaitingReply, priceNoBooking, unansweredQuestions } from './people-sql.ts';

// JOR-06 (H-133): one SQL function per catalog id; the record is exhaustive over the catalog.

type Run = (tx: Tx, input: InsightInput) => Promise<InsightAnswer>;

const RUNS: Readonly<Record<InsightQuery, Run>> = {
  [InsightQuery.awaitingReply]: awaitingReply,
  [InsightQuery.priceNoBooking]: priceNoBooking,
  [InsightQuery.emptySlotsNextWeek]: emptySlotsNextWeek,
  [InsightQuery.bookingsBySource]: bookingsBySource,
  [InsightQuery.abandonmentByStage]: abandonmentByStage,
  [InsightQuery.unansweredQuestions]: unansweredQuestions,
  [InsightQuery.occupancyByDayPeriod]: occupancyByDayPeriod,
  [InsightQuery.leadsByService]: leadsByService,
  [InsightQuery.conversionByStage]: conversionByStage,
};

/** Runs one catalog question in the caller's tenant transaction. */
export const runInsight = (tx: Tx, queryId: InsightQuery, input: InsightInput) =>
  RUNS[queryId](tx, input);
