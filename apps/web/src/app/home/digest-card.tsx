import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Locale } from '@/i18n/locale';
import { defineMessages } from '@/i18n/messages';
import { Route } from '@/routes';
import { useCanSeeResults } from '../results/results-access';
import { InsightQuery } from '../results/insights-api';
import { useDigest } from './home-api';
import { DigestAction, digestSentence, hasDigest } from './digest-model';

// H-170: the week in one sentence and at most two things worth doing next, from the API's counts.

const Copy = defineMessages({
  [Locale.ptBR]: {
    heading: 'Sua semana',
    [DigestAction.priceNoBooking]: 'Ver quem perguntou o preço e não marcou',
    [DigestAction.emptySlots]: 'Ver os horários vagos',
  },
  [Locale.enUS]: {},
});

const QUESTION_PARAM = 'pergunta';
const PATHS = {
  [DigestAction.priceNoBooking]: `${Route.resultsAsk}?${QUESTION_PARAM}=${InsightQuery.priceNoBooking}`,
  [DigestAction.emptySlots]: Route.agenda,
} satisfies Record<DigestAction, string>;

/** Not for the receptionist (no `results: read`); hidden while the week is empty. */
export function DigestCard() {
  const canSeeResults = useCanSeeResults();
  const digest = useDigest(canSeeResults).data;
  if (!canSeeResults || !digest || !hasDigest(digest)) return null;
  return (
    <section
      aria-label={Copy.heading}
      className="mx-4 mt-8 grid gap-3 rounded-2xl bg-card p-5 shadow-card md:mx-0 md:p-6"
    >
      <h2 className="text-lg">{Copy.heading}</h2>
      <p className="text-pretty">{digestSentence(digest)}</p>
      {digest.actions.length > 0 && (
        <ul className="grid divide-y">
          {digest.actions.map((action) => (
            <li key={action}>
              <Link
                to={PATHS[action]}
                className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium"
              >
                {Copy[action]}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
