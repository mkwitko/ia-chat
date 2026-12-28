import { useAui } from '@assistant-ui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { applyChanges, gapsQuery, type ProposedChange, type ScreenLink } from './config-chat-api';
import { appliedParts, Role, type ChangeCardData } from './chat-model';
import { CardState, cardStateOf, keepCardState } from './chat-session';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** H-276: before and after in the conversation; nothing changes until "Aplicar". */
export function ChangeCard({ data }: Readonly<{ data: ChangeCardData }>) {
  const [state, setState] = useState(() => cardStateOf(data.id));
  const decide = (next: CardState) => {
    keepCardState(data.id, next);
    setState(next);
  };
  return (
    <section
      aria-label={Copy.cardHeading}
      className="grid gap-3 rounded-2xl bg-card p-4 shadow-card md:p-5"
    >
      <ul className="grid gap-3">
        {data.changes.map((change) => (
          <ChangeRow key={`${change.title}-${change.after}`} change={change} />
        ))}
      </ul>
      {state && <Decided state={state} />}
      {state === CardState.applied && <ScreenLinks data={linksOf(data.changes)} />}
      {!state && <Actions changes={data.changes} onDecide={decide} />}
    </section>
  );
}

/** One button per screen, however many changes landed on it (H-280). */
const linksOf = (changes: readonly ProposedChange[]): ScreenLink[] =>
  [...new Map(changes.map(({ link }) => [link.to, link])).values()].map(({ label, to }) => ({
    to,
    label: Copy.seeIn(label),
  }));

/** Past this many letters the two values read better one under the other. */
const ONE_LINE = 60;

function ChangeRow({ change }: Readonly<{ change: ProposedChange }>) {
  const long = change.before.length + change.after.length > ONE_LINE;
  return (
    <li className="grid gap-1">
      <p className="font-semibold text-pretty">{change.title}</p>
      {long ? <LongValues change={change} /> : <ShortValues change={change} />}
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

function Decided({ state }: Readonly<{ state: CardState }>) {
  const applied = state === CardState.applied;
  const Icon = applied ? Check : X;
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
      <Icon className="size-4" aria-hidden="true" />
      {applied ? Copy.appliedBadge : Copy.discardedBadge}
    </p>
  );
}

/** Applies, then the chat goes on by itself with the next point missing. */
function useApply(changes: ProposedChange[], onApplied: () => void) {
  const client = useQueryClient();
  const chat = useAui();
  return useMutation({
    mutationFn: () => applyChanges(changes),
    // Either way: a failure half-way still changed something, and every screen reads it again.
    onSettled: () => client.invalidateQueries(),
    onSuccess: async () => {
      onApplied();
      const missing = await client.query({ ...gapsQuery, staleTime: 0 }).catch(() => undefined);
      const content = appliedParts(missing?.gaps);
      chat.thread.append({ role: Role.assistant, content, startRun: false });
    },
    onError: () => notifyError(Copy.applyFailed, Copy.applyFailedHint),
  });
}

function Actions({
  changes,
  onDecide,
}: Readonly<{ changes: ProposedChange[]; onDecide: (state: CardState) => void }>) {
  const apply = useApply(changes, () => {
    onDecide(CardState.applied);
  });
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        pending={apply.isPending}
        onClick={() => {
          apply.mutate();
        }}
      >
        {Copy.apply}
      </Button>
      <Button
        variant="ghost"
        disabled={apply.isPending}
        onClick={() => {
          onDecide(CardState.discarded);
        }}
      >
        {Copy.discard}
      </Button>
    </div>
  );
}

/** The screens that settle it by hand: the panel's own, opened from the chat. */
export function ScreenLinks({ data }: Readonly<{ data: ScreenLink[] }>) {
  return (
    <ul className="flex flex-wrap gap-2">
      {data.map((link) => (
        <li key={link.to}>
          <Button asChild variant="outline">
            <Link to={link.to}>
              {link.label}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </li>
      ))}
    </ul>
  );
}
