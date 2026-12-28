import { useAui } from '@assistant-ui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { notifyError } from '@/lib/notify';
import {
  applyChanges,
  gapsQuery,
  reportDiscard,
  type ProposedChange,
  type ScreenLink,
} from './config-chat-api';
import { ChangeRow } from './change-row';
import {
  appliedParts,
  Role,
  splitChanges,
  textPart,
  type ChangeCardData,
  type ChangeChoice,
} from './chat-model';
import { CardState, decisionOf, keepDecision } from './chat-session';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** Mirrors apps/api/src/config-text/routes.ts. */
const HINTS: Readonly<Record<string, string>> = {
  time_taken: Copy.timeTakenHint,
  busy: Copy.busyHint,
};

/** H-276: before and after in the conversation; nothing changes until "Aplicar". */
export function ChangeCard({ data }: Readonly<{ data: ChangeCardData }>) {
  const { changes } = data;
  const [decision, setDecision] = useState(() => decisionOf(data.id));
  const [left, setLeft] = useState<readonly number[]>(decision?.skipped ?? []);
  const decide = (state: CardState) => {
    const next = { state, skipped: left };
    keepDecision(data.id, next);
    setDecision(next);
  };
  const toggle = (index: number) => {
    setLeft(left.includes(index) ? left.filter((one) => one !== index) : [...left, index]);
  };
  const state = decision?.state;
  const applied = state === CardState.applied;
  const choice = splitChanges(changes, left);
  return (
    <section
      aria-label={Copy.cardHeading}
      className="grid gap-3 rounded-2xl bg-card p-4 shadow-card md:p-5"
    >
      <ChangeList changes={changes} left={left} state={state} onToggle={toggle} />
      {state && <Decided state={state} />}
      {applied && <ScreenLinks data={linksOf(choice.picked)} />}
      {!state && <Actions choice={choice} onDecide={decide} />}
    </section>
  );
}

interface ChangeListProps {
  changes: readonly ProposedChange[];
  left: readonly number[];
  state: CardState | undefined;
  onToggle: (index: number) => void;
}

/** H-282: with more than one change, each can be left out before "Aplicar". */
function ChangeList({ changes, left, state, onToggle }: Readonly<ChangeListProps>) {
  const choosing = !state && changes.length > 1;
  return (
    <>
      {choosing && <p className="text-sm text-muted-foreground">{Copy.pickHint}</p>}
      <ul className="grid gap-3">
        {changes.map((change, index) => (
          <ChangeRow
            key={`${change.title}-${change.after}`}
            change={change}
            picked={!left.includes(index)}
            skipped={state === CardState.applied && left.includes(index)}
            onToggle={
              choosing
                ? () => {
                    onToggle(index);
                  }
                : undefined
            }
          />
        ))}
      </ul>
    </>
  );
}

/** One button per screen, however many changes landed on it (H-280). */
const linksOf = (changes: readonly ProposedChange[]): ScreenLink[] =>
  [...new Map(changes.map(({ link }) => [link.to, link])).values()].map(({ label, to }) => ({
    to,
    label: Copy.seeIn(label),
  }));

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
function useApply(choice: ChangeChoice, onApplied: () => void) {
  const client = useQueryClient();
  const chat = useAui();
  return useMutation({
    mutationFn: () => applyChanges(choice.picked),
    // Either way: a failure half-way still changed something, and every screen reads it again.
    onSettled: () => client.invalidateQueries(),
    onSuccess: async () => {
      onApplied();
      const missing = await client.query({ ...gapsQuery, staleTime: 0 }).catch(() => undefined);
      const content = appliedParts(missing?.gaps, choice);
      chat.thread.append({ role: Role.assistant, content, startRun: false });
    },
    onError: (error) => {
      const code = error instanceof ApiError ? error.code : undefined;
      notifyError(Copy.applyFailed, HINTS[code ?? ''] ?? Copy.applyFailedHint);
    },
  });
}

/** Asks what was off, and lets the next suggestions know (H-285). */
function useDiscard(changes: readonly ProposedChange[]) {
  const chat = useAui();
  return () => {
    // Only a hint for later: losing it is no reason to bother the owner.
    reportDiscard(changes).catch(() => undefined);
    const content = [textPart(Copy.discarded)];
    chat.thread.append({ role: Role.assistant, content, startRun: false });
  };
}

function Actions({
  choice,
  onDecide,
}: Readonly<{ choice: ChangeChoice; onDecide: (state: CardState) => void }>) {
  const apply = useApply(choice, () => {
    onDecide(CardState.applied);
  });
  const discard = useDiscard([...choice.picked, ...choice.skipped]);
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        pending={apply.isPending}
        disabled={choice.picked.length === 0}
        onClick={() => {
          apply.mutate();
        }}
      >
        {choice.skipped.length > 0 ? Copy.applyPicked(choice.picked.length) : Copy.apply}
      </Button>
      <Button
        variant="ghost"
        disabled={apply.isPending}
        onClick={() => {
          onDecide(CardState.discarded);
          discard();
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
