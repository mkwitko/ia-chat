import { conversationPath } from '@/routes';
import { OpenClientPanel } from './open-panel';
import type { ScoreRecord } from './operator-api';
import { OperatorCopy } from './operator-copy';

const Copy = OperatorCopy.scores;

interface ClientScoresProps {
  tenantId: string;
  name: string;
  scores: ScoreRecord;
}

/** H-299: yesterday's score of every conversation, the worst ones first and one tap away. */
export function ClientScores({ tenantId, name, scores }: Readonly<ClientScoresProps>) {
  const last = scores.days.at(-1);
  return (
    <section className="grid gap-4 rounded-xl bg-card p-4 text-sm tabular-nums shadow-card">
      <div className="grid gap-1">
        <h2 className="text-lg">{Copy.heading}</h2>
        <p className="text-muted-foreground">
          {last ? Copy.day(last.day, last.average, last.conversations) : Copy.none}
        </p>
      </div>
      {scores.worst.length > 0 && (
        <ul className="grid divide-y divide-border">
          {scores.worst.map(({ conversationId, day, score, problems }) => (
            <li
              key={`${conversationId}-${day}`}
              className="flex flex-wrap items-center justify-between gap-3 py-2"
            >
              <p>
                <span className="font-semibold">{Copy.score(score)}</span> · {Copy.date(day)} ·{' '}
                {problems.map((problem) => Copy.problems[problem]).join(', ')}
              </p>
              <OpenClientPanel
                tenantId={tenantId}
                name={name}
                landing={conversationPath(conversationId)}
                label={Copy.open}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
