import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { useSuggestTone, type Tone } from './setup-api';
import { ToneSuggestCopy as Copy } from './setup-copy';

const UNAVAILABLE = 503;

type Answers = Tone['answers'];

/**
 * "Sugerir com IA", behind a click. The proposal is only shown: it changes the form when the
 * professional accepts it, and nothing is saved until they press Salvar.
 */
export function ToneSuggest({ onAccept }: Readonly<{ onAccept: (answers: Answers) => void }>) {
  const suggest = useSuggestTone();
  const [proposal, setProposal] = useState<Answers | null>(null);
  const empty = suggest.isSuccess && !proposal;
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border bg-card p-4">
      <p className="text-sm font-semibold">{Copy.title}</p>
      <p className="text-sm text-muted-foreground">{Copy.why}</p>
      <Button
        type="button"
        variant="outline"
        disabled={suggest.isPending}
        onClick={() => {
          setProposal(null);
          suggest.mutate(undefined, {
            onSuccess: ({ answers }) => {
              setProposal(answers);
            },
          });
        }}
      >
        {suggest.isPending ? Copy.loading : Copy.action}
      </Button>
      {suggest.isError && <p role="alert">{errorText(suggest.error)}</p>}
      {empty && <p role="status">{Copy.empty}</p>}
      {proposal && (
        <Proposal
          answers={proposal}
          onAccept={() => {
            onAccept(proposal);
            setProposal(null);
          }}
          onDiscard={() => {
            setProposal(null);
          }}
        />
      )}
    </div>
  );
}

const errorText = (error: Error) =>
  error instanceof ApiError && error.status === UNAVAILABLE ? Copy.off : Copy.failed;

function Proposal({
  answers,
  onAccept,
  onDiscard,
}: Readonly<{ answers: Answers; onAccept: () => void; onDiscard: () => void }>) {
  return (
    <div className="grid gap-2" role="status">
      <ul className="list-disc pl-5 text-sm">
        <li>{Copy.formality[answers.formality]}</li>
        <li>{Copy.emoji[answers.emoji]}</li>
        {answers.greeting && <li>{Copy.greeting(answers.greeting)}</li>}
        {answers.farewell && <li>{Copy.farewell(answers.farewell)}</li>}
      </ul>
      <p className="text-sm text-muted-foreground">{Copy.approveHint}</p>
      <div className="flex gap-2">
        <Button type="button" onClick={onAccept}>
          {Copy.accept}
        </Button>
        <Button type="button" variant="outline" onClick={onDiscard}>
          {Copy.discard}
        </Button>
      </div>
    </div>
  );
}
