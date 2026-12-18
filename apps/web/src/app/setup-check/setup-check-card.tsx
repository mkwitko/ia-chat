import { ChevronRight, ClipboardCheck, OctagonAlert, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { FIX_ROUTE, Severity, useSetupCheck, type SetupIssue } from './setup-check-api';
import { SetupCheckCopy as Copy } from './setup-check-copy';

/**
 * H-128: what is missing or contradicts itself, one row per issue, each opening the screen that
 * fixes it. Blockers first (they stop "Ligar o assistente"); warnings never switch it off.
 * Nothing to show: nothing rendered. `skip` hides codes another card already lists.
 */
export function SetupCheckCard({
  skip,
  className,
}: Readonly<{ skip?: ReadonlySet<string>; className?: string }>) {
  const check = useSetupCheck();
  const issues = (check.data?.issues ?? []).filter((issue) => !skip?.has(issue.code));
  if (issues.length === 0) return null;
  const blockers = issues.filter((issue) => issue.severity === Severity.blocker).length;
  return (
    <section
      aria-label={Copy.title}
      className={cn(
        '@container mx-4 grid gap-4 rounded-2xl bg-card p-5 shadow-card md:mx-0 md:p-6',
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-attention-soft text-attention">
          <ClipboardCheck className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 className="text-lg">{Copy.title}</h2>
          <p className="text-sm text-pretty text-muted-foreground">
            {blockers > 0 ? Copy.blocked(blockers) : Copy.warnings(issues.length)}
          </p>
        </div>
      </div>
      <IssueList issues={issues} />
    </section>
  );
}

/** One notice at a time: the first (blockers come first), the rest behind "Ver outros pontos". */
function IssueList({ issues }: Readonly<{ issues: SetupIssue[] }>) {
  const [first, ...rest] = issues.toSorted(
    (a, b) => Number(b.severity === Severity.blocker) - Number(a.severity === Severity.blocker),
  );
  if (!first) return null;
  return (
    <div className="grid gap-1">
      <IssueRow issue={first} />
      {rest.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-2xl px-3 text-sm font-semibold text-primary hover:bg-muted">
            {Copy.more(rest.length)}
          </summary>
          <ul className="grid gap-1">
            {rest.map((issue) => (
              <li key={`${issue.code}-${issue.text}`}>
                <IssueRow issue={issue} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function IssueRow({ issue }: Readonly<{ issue: SetupIssue }>) {
  const blocker = issue.severity === Severity.blocker;
  const Icon = blocker ? OctagonAlert : TriangleAlert;
  return (
    <Link
      to={FIX_ROUTE[issue.fix]}
      className="flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Icon
        className={cn('size-5 shrink-0', blocker ? 'text-danger' : 'text-attention')}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 text-pretty">
        <span className="sr-only">{blocker ? Copy.blocker : Copy.warning}: </span>
        {issue.text}
      </span>
      <span className="hidden shrink-0 text-sm text-muted-foreground @md:inline">{Copy.fix}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
