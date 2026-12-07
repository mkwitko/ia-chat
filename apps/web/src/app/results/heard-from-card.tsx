import { ChartCard, StackedBar } from './results-charts';
import type { ResultsView } from './results-api';

// H-110: "como conheceu o consultório", the new patients' own answer; only who answered is counted.

const TITLE = 'Como os novos pacientes conheceram você';
const LABELS: Readonly<Record<string, string>> = {
  referral: 'Indicação',
  instagram: 'Instagram',
  google: 'Google',
  passing_by: 'Passou na frente',
  other: 'Outro',
};
const QUIET = 'bg-line-strong';
const TONES = ['bg-jade', 'bg-sun', 'bg-foreground', QUIET, 'bg-jade-soft'];

/** Null until someone answered: the card appears only when the pre-registration is in use. */
export function HeardFromCard({ results }: Readonly<{ results: ResultsView }>) {
  if (results.byHeardFrom.length === 0) return null;
  const parts = results.byHeardFrom.map(({ heardFrom, count }, index) => ({
    label: LABELS[heardFrom] ?? heardFrom,
    count,
    tone: TONES[index % TONES.length] ?? QUIET,
  }));
  return (
    <ChartCard title={TITLE} parts={parts}>
      <StackedBar parts={parts} />
    </ChartCard>
  );
}
