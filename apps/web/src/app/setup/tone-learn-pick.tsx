import { useState } from 'react';
import { formatPhone } from '@/lib/phone';
import { Button } from '@/components/ui/button';
import { useConversations, type ConversationSummary } from '../inbox/inbox-api';
import { AreaField } from './fields';
import type { LearnInput } from './tone-learn-api';
import { ToneLearnCopy as Copy } from './tone-learn-copy';

// H-70: step 1, which conversations and/or pasted messages to learn from.

const MAX_CONVERSATIONS = 20;
const MAX_PASTED = 40;
const MAX_LINE = 500;
const PASTE_ROWS = 5;
const LINE = /\r?\n/;

const linesOf = (text: string) =>
  text
    .split(LINE)
    .map((line) => line.trim().slice(0, MAX_LINE))
    .filter(Boolean)
    .slice(0, MAX_PASTED);

interface PickProps {
  pending: boolean;
  onAnalyze: (input: LearnInput) => void;
}

export function ToneLearnPick({ pending, onAnalyze }: Readonly<PickProps>) {
  const conversations = useConversations();
  const [chosen, setChosen] = useState<string[]>([]);
  const [pasted, setPasted] = useState('');
  const toggle = (id: string) => {
    setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  };
  const ready = chosen.length > 0 || linesOf(pasted).length > 0;
  return (
    <div className="grid gap-4">
      <Conversations items={conversations.data ?? []} chosen={chosen} onToggle={toggle} />
      <AreaField
        id="learn-pasted"
        label={Copy.pasted}
        hint={Copy.pastedHint}
        value={pasted}
        onChange={setPasted}
        rows={PASTE_ROWS}
      />
      <div>
        <Button
          type="button"
          pending={pending}
          disabled={!ready}
          onClick={() => {
            onAnalyze({ conversationIds: chosen, pasted: linesOf(pasted) });
          }}
        >
          {Copy.analyze}
        </Button>
      </div>
    </div>
  );
}

interface ListProps {
  items: ConversationSummary[];
  chosen: string[];
  onToggle: (id: string) => void;
}

function Conversations({ items, chosen, onToggle }: Readonly<ListProps>) {
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{Copy.conversationsEmpty}</p>;
  const full = chosen.length >= MAX_CONVERSATIONS;
  return (
    <fieldset className="grid gap-2">
      <legend className="pb-1 font-semibold">{Copy.conversations}</legend>
      <p className="text-sm tabular-nums" aria-live="polite">
        {Copy.selected(chosen.length, MAX_CONVERSATIONS)}
      </p>
      <ul className="grid max-h-72 gap-1 overflow-y-auto">
        {items.map((item) => {
          const on = chosen.includes(item.id);
          return (
            <li key={item.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={full && !on}
                  className="size-5 accent-primary"
                  onChange={() => {
                    onToggle(item.id);
                  }}
                />
                {item.name ?? (item.phone ? formatPhone(item.phone) : Copy.unnamed)}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
