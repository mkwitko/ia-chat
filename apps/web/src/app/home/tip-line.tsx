import { Lightbulb } from 'lucide-react';
import { Link } from 'react-router';
import { HomeCopy } from './home-copy';
import type { StatusAction } from './status-model';

/** The suggestion as the last line of "Situação do atendimento" (round 6): no card of its own. */
export function TipLine({ tip }: Readonly<{ tip: { title: string; action: StatusAction } }>) {
  return (
    <div className="mt-3 grid gap-1 border-t pt-3 text-sm">
      <p className="flex items-start gap-2">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 text-pretty">
          <span className="font-medium">{HomeCopy.status.tipLabel}</span> {tip.title}
        </span>
      </p>
      {tip.action.to && (
        <Link
          to={tip.action.to}
          className="ml-6 flex min-h-11 min-w-11 w-fit items-center font-semibold underline underline-offset-4"
        >
          {tip.action.label}
        </Link>
      )}
    </div>
  );
}
