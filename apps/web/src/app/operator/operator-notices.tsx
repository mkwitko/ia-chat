import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { Route } from '@/routes';
import { useIsOperator } from './operator-api';
import { OperatorCopy as Copy } from './operator-copy';

/** Entry of "Mais" that exists only for platform operators. */
export function OperatorLink() {
  if (!useIsOperator()) return null;
  return (
    <Link
      to={Route.operator}
      className="flex min-h-16 items-center gap-3 border-b px-4 text-base font-semibold hover:bg-muted"
    >
      <span className="flex-1">{Copy.title}</span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
