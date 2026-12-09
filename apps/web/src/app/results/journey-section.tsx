import { Route as RouteIcon } from 'lucide-react';
import { RiseBlock } from '../screens/rise';
import { AnswerView } from './answer-view';
import { InsightQuery, useJourney, type InsightAnswer } from './insights-api';
import type { Period } from './results-api';
import { ReportSection } from './report-sections';

// JOR-06, Resultados › "Jornada": where people stop and how far they get, from the journey events
// (H-126) and the agenda. A block with nothing to count does not show; no zeros.

const TITLE = 'Jornada';
const BLOCK_TITLE: Readonly<Record<string, string>> = {
  [InsightQuery.conversionByStage]: 'Do primeiro contato ao atendimento',
  [InsightQuery.abandonmentByStage]: 'Onde as conversas param',
  [InsightQuery.leadsByService]: 'Interesse por serviço',
  [InsightQuery.bookingsBySource]: 'Quem marcou',
  [InsightQuery.occupancyByDayPeriod]: 'Dias e períodos com mais atendimento',
  [InsightQuery.unansweredQuestions]: 'Perguntas sem resposta',
};

export function JourneySection({ period, index }: Readonly<{ period: Period; index: number }>) {
  const journey = useJourney(period).data;
  const shown = journey?.answers.filter((one) => one.total > 0) ?? [];
  if (shown.length === 0) return null;
  return (
    <RiseBlock index={index}>
      <ReportSection title={TITLE} icon={RouteIcon}>
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((answer) => (
            <JourneyBlock key={answer.queryId} answer={answer} />
          ))}
        </div>
      </ReportSection>
    </RiseBlock>
  );
}

function JourneyBlock({ answer }: Readonly<{ answer: InsightAnswer }>) {
  return (
    <div className="grid content-start gap-3 rounded-2xl bg-card p-5 shadow-card">
      <p className="font-semibold">{BLOCK_TITLE[answer.queryId]}</p>
      <AnswerView answer={answer} />
    </div>
  );
}
