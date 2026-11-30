import { Link } from 'react-router';
import { Route } from '@/routes';
import { DepositsCopy as Copy } from './deposits-copy';
import { usePendingDepositCount } from './deposits-api';

/** Spec 10, "Agenda": a line at the top when deposits wait for the professional's confirmation. */
export function PendingDepositsLink() {
  const count = usePendingDepositCount();
  if (count === 0) return null;
  return (
    <Link
      to={Route.deposits}
      className="block rounded-lg border bg-card px-4 py-3 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      {Copy.pending(count)}
    </Link>
  );
}
