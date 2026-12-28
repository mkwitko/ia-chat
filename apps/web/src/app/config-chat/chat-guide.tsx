import { ThreadPrimitive } from '@assistant-ui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { focusField } from './chat-field';
import { CHAT_TOPICS, promptLabel } from './chat-topics';
import { dismissTip, gapsQuery, useConfigGaps, type ChatTip } from './config-chat-api';
import { ConfigChatCopy as Copy } from './config-chat-copy';

const ROW =
  'min-h-11 min-w-0 flex-1 rounded-xl px-3 py-2 text-left text-pretty transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** Puts the sentence in the field, for the owner to complete or just send. */
function Prompt({ prompt, onPick, children, className }: Readonly<PromptProps>) {
  return (
    <ThreadPrimitive.Suggestion prompt={prompt} send={false} asChild>
      <button
        type="button"
        className={className}
        onClick={() => {
          onPick?.();
          focusField();
        }}
      >
        {children}
      </button>
    </ThreadPrimitive.Suggestion>
  );
}
interface PromptProps {
  prompt: string;
  onPick?: () => void;
  children: ReactNode;
  className: string;
}

/** H-285: up to three suggestions from what is going wrong, each one closed with a tap. */
export function ChatTips() {
  const tips = useConfigGaps().data?.tips ?? [];
  const dismiss = useDismiss();
  if (tips.length === 0) return null;
  return (
    <section aria-labelledby="chat-tips" className="grid gap-2 md:pl-13">
      <h2 id="chat-tips" className="text-sm font-semibold text-muted-foreground">
        {Copy.tipsTitle}
      </h2>
      <ul className="grid gap-1 rounded-2xl bg-card p-2 shadow-card">
        {tips.map((tip) => (
          <li key={tip.key} className="flex items-center gap-1">
            <TipAction tip={tip} />
            <Button
              variant="ghost"
              size="icon"
              className="bg-transparent"
              aria-label={Copy.dismissTip(tip.text)}
              onClick={() => {
                dismiss.mutate(tip.key);
              }}
            >
              <X aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TipAction({ tip }: Readonly<{ tip: ChatTip }>) {
  if (tip.prompt)
    return (
      <Prompt prompt={tip.prompt} className={ROW}>
        {tip.text}
      </Prompt>
    );
  if (!tip.link) return <p className={ROW}>{tip.text}</p>;
  return (
    <Link to={tip.link.to} className={`${ROW} flex items-center gap-2`}>
      <span className="flex-1">{tip.text}</span>
      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/** Gone at once; if the server did not hear it, it comes back on the next visit. */
function useDismiss() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: dismissTip,
    onMutate: (key: string) => {
      client.setQueryData(
        gapsQuery.queryKey,
        (now: Awaited<ReturnType<typeof gapsQuery.queryFn>> | undefined) =>
          now ? { ...now, tips: now.tips.filter((tip) => tip.key !== key) } : now,
      );
    },
  });
}

/** Everything the chat does, by subject. */
export function ChatTopics({ id, onPick }: Readonly<{ id: string; onPick: () => void }>) {
  return (
    <section
      id={id}
      aria-label={Copy.topics}
      className="grid max-h-[45dvh] gap-5 overflow-y-auto rounded-3xl border bg-card p-4 shadow-card sm:grid-cols-2"
    >
      {CHAT_TOPICS.map(({ title, prompts }) => (
        <div key={title} className="grid content-start gap-1">
          <h2 className="px-3 text-sm font-semibold text-muted-foreground">{title}</h2>
          <ul className="grid">
            {prompts.map((prompt) => (
              <li key={prompt} className="flex">
                <Prompt prompt={prompt} onPick={onPick} className={ROW}>
                  {promptLabel(prompt)}
                </Prompt>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
