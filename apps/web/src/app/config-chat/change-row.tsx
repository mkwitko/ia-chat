import { ArrowRight } from 'lucide-react';
import type { ProposedChange } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** Past this many letters the two values read better one under the other. */
const ONE_LINE = 60;

interface ChangeRowProps {
  change: ProposedChange;
  picked: boolean;
  /** Absent: a card with one change, or already decided, has nothing to choose. */
  onToggle?: (() => void) | undefined;
  /** An applied card where this one was left out. */
  skipped: boolean;
}

export function ChangeRow({ change, picked, onToggle, skipped }: Readonly<ChangeRowProps>) {
  const long = change.before.length + change.after.length > ONE_LINE;
  return (
    <li className="grid gap-1">
      {onToggle ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-pretty">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={picked}
            onChange={onToggle}
          />
          {change.title}
        </label>
      ) : (
        <p className="font-semibold text-pretty">{change.title}</p>
      )}
      {skipped && <p className="text-sm text-muted-foreground">{Copy.skipped}</p>}
      {!skipped && (long ? <LongValues change={change} /> : <ShortValues change={change} />)}
    </li>
  );
}

function LongValues({ change }: Readonly<{ change: ProposedChange }>) {
  return (
    <dl className="grid gap-2 whitespace-pre-line">
      <div>
        <dt className="text-sm text-muted-foreground">{Copy.before}</dt>
        <dd className="text-pretty text-muted-foreground">{change.before}</dd>
      </div>
      <div className="rounded-lg bg-jade-soft px-3 py-2 text-jade-ink">
        <dt className="text-sm">{Copy.after}</dt>
        <dd className="font-medium text-pretty">{change.after}</dd>
      </div>
    </dl>
  );
}

function ShortValues({ change }: Readonly<{ change: ProposedChange }>) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-pretty">
      <span className="sr-only">{Copy.before}: </span>
      <span className="text-muted-foreground line-through decoration-line-strong">
        {change.before}
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{Copy.after}: </span>
      <span className="rounded-lg bg-jade-soft px-2 py-0.5 font-medium text-jade-ink">
        {change.after}
      </span>
    </p>
  );
}
