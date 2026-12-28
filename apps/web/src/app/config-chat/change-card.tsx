import { useAui } from '@assistant-ui/react';
import { ArrowRight, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { reportDiscard, type ProposedChange, type ScreenLink } from './config-chat-api';
import { ChangeRow } from './change-row';
import { DocumentFields, lacksDocument, withDocument, type Documents } from './charge-document';
import { useApply } from './use-apply';
import { Role, splitChanges, textPart, type ChangeCardData, type ChangeChoice } from './chat-model';
import { CardState, decisionOf, keepDecision } from './chat-session';
import { ConfigChatCopy as Copy } from './config-chat-copy';

/** H-276: before and after in the conversation; nothing changes until "Aplicar". */
export function ChangeCard({ data }: Readonly<{ data: ChangeCardData }>) {
  const { changes } = data;
  const [decision, setDecision] = useState(() => decisionOf(data.id));
  const [left, setLeft] = useState<readonly number[]>(decision?.skipped ?? []);
  const decide = (state: CardState, out = left) => {
    const next = { state, skipped: out };
    setLeft(out);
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
      {!state && (
        <Actions
          choice={choice}
          onApplied={({ skipped }) => {
            const out = skipped.map((one) => changes.indexOf(one));
            decide(CardState.applied, out);
          }}
          onDiscarded={() => {
            decide(CardState.discarded);
          }}
        />
      )}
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

interface ActionsProps {
  choice: ChangeChoice;
  onApplied: (done: ChangeChoice) => void;
  onDiscarded: () => void;
}

function Actions({ choice, onApplied, onDiscarded }: Readonly<ActionsProps>) {
  const [documents, setDocuments] = useState<Documents>({});
  const apply = useApply(choice, onApplied);
  const ready = choice.picked.map((one) => withDocument(one, documents));
  const discard = useDiscard([...choice.picked, ...choice.skipped]);
  return (
    <>
      <DocumentFields changes={choice.picked} documents={documents} onChange={setDocuments} />
      <div className="flex flex-wrap gap-2">
        <Button
          pending={apply.isPending}
          disabled={ready.length === 0 || ready.some(lacksDocument)}
          onClick={() => {
            apply.mutate(ready);
          }}
        >
          {choice.skipped.length > 0 ? Copy.applyPicked(choice.picked.length) : Copy.apply}
        </Button>
        <Button
          variant="ghost"
          disabled={apply.isPending}
          onClick={() => {
            onDiscarded();
            discard();
          }}
        >
          {Copy.discard}
        </Button>
      </div>
    </>
  );
}

/** The screens that settle it by hand: the panel's own, opened from the chat. */
export function ScreenLinks({ data }: Readonly<{ data: ScreenLink[] }>) {
  return (
    <ul className="flex flex-wrap gap-2">
      {data.map((link) => (
        <li key={link.to} className="max-w-full">
          {/* A long name wraps: on one line it made the whole chat wider than the phone. */}
          <Button
            asChild
            variant="outline"
            className="h-auto min-h-11 max-w-full whitespace-normal"
          >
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
