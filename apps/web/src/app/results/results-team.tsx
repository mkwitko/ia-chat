import { CardList, Section } from '../screens/section';
import type { ResultsView } from './results-api';
import { ResultsCopy as Copy } from './results-copy';

/** Clínica, "Relatório por profissional": the agenda counts of each one. Hidden with one. */
export function TeamResults({ team }: Readonly<{ team: ResultsView['byProfessional'] }>) {
  if (team.length === 0) return null;
  return (
    <Section title={Copy.teamTitle}>
      <CardList>
        {team.map((one) => (
          <li key={one.id} className="grid min-h-11 gap-0.5 px-4 py-2">
            <span className="font-semibold">{one.name}</span>
            <span className="text-sm text-muted-foreground tabular-nums">
              {Copy.teamLine(one.booked, one.attended, one.noShow)}
            </span>
          </li>
        ))}
      </CardList>
    </Section>
  );
}
