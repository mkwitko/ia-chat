import { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { useLearnTone, type LearnedStyle } from './tone-learn-api';
import { ToneLearnCopy as Copy } from './tone-learn-copy';
import { ToneLearnPick } from './tone-learn-pick';
import { ToneLearnReview } from './tone-learn-review';

const UNAVAILABLE = 503;
const PAYMENT_REQUIRED = 402;
const TOO_MANY = 429;

/**
 * H-70, "Aprender com as minhas conversas": behind a click; the proposal is only shown, each
 * example is approved one by one, and nothing is saved until the form is saved.
 */
export function ToneLearn({
  onUse,
}: Readonly<{ onUse: (style: LearnedStyle['style'], examples: string[]) => void }>) {
  const learn = useLearnTone();
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    learn.reset();
  };
  return (
    <section className="grid gap-4 rounded-2xl border-2 border-jade/40 bg-jade-soft/60 p-5 md:p-6">
      <div className="grid justify-items-center gap-3 text-center sm:flex sm:items-center sm:gap-6 sm:text-left">
        <EmptyArtDrawing art={EmptyArt.importChat} />
        <div className="grid justify-items-center gap-2 sm:justify-items-start">
          <h2 className="text-xl">{Copy.title}</h2>
          <p className="text-pretty text-muted-foreground">{Copy.lead}</p>
          {!open && (
            <Button
              type="button"
              className="mt-1"
              onClick={() => {
                setOpen(true);
              }}
            >
              <MessageCircle aria-hidden="true" />
              {Copy.open}
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{Copy.why}</p>
      {open && <Steps learn={learn} onClose={close} onUse={onUse} />}
    </section>
  );
}

interface StepsProps {
  learn: ReturnType<typeof useLearnTone>;
  onClose: () => void;
  onUse: (style: LearnedStyle['style'], examples: string[]) => void;
}

/** Pick, then review; closing starts over. */
function Steps({ learn, onClose, onUse }: Readonly<StepsProps>) {
  const proposal = learn.data?.proposal;
  if (proposal)
    return (
      <ToneLearnReview
        learned={proposal}
        onDiscard={onClose}
        onUse={(style, examples) => {
          onUse(style, examples);
          onClose();
        }}
      />
    );
  return (
    <div className="grid w-full gap-3">
      <ToneLearnPick
        pending={learn.isPending}
        onAnalyze={(input) => {
          learn.mutate(input);
        }}
      />
      <Problem learn={learn} />
      <Button type="button" variant="ghost" onClick={onClose}>
        {Copy.close}
      </Button>
    </div>
  );
}

function Problem({ learn }: Readonly<{ learn: ReturnType<typeof useLearnTone> }>) {
  if (learn.isError) return <p role="alert">{errorText(learn.error)}</p>;
  if (learn.data && !learn.data.proposal)
    return <p role="status">{Copy.tooFew(learn.data.used, learn.data.needed)}</p>;
  return null;
}

function errorText(error: Error): string {
  if (!(error instanceof ApiError)) return Copy.failed;
  if (error.status === UNAVAILABLE) return Copy.off;
  if (error.status === PAYMENT_REQUIRED) return Copy.locked;
  return error.status === TOO_MANY ? Copy.limit : Copy.failed;
}
