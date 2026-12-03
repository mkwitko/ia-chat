import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { LearnedStyle } from './tone-learn-api';
import { ToneLearnCopy as Copy } from './tone-learn-copy';

// H-70: step 2. The owner approves each example before anything reaches the form.

interface ReviewProps {
  learned: LearnedStyle;
  onUse: (style: LearnedStyle['style'], examples: string[]) => void;
  onDiscard: () => void;
}

export function ToneLearnReview({ learned, onUse, onDiscard }: Readonly<ReviewProps>) {
  const [approved, setApproved] = useState<string[]>(learned.examples);
  const toggle = (example: string) => {
    setApproved(
      approved.includes(example)
        ? approved.filter((item) => item !== example)
        : [...approved, example],
    );
  };
  return (
    <div className="grid gap-4" role="status">
      <Summary learned={learned} />
      <ExampleList examples={learned.examples} approved={approved} onToggle={toggle} />
      <p className="text-sm text-muted-foreground">{Copy.useHint}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => {
            onUse(
              learned.style,
              learned.examples.filter((example) => approved.includes(example)),
            );
          }}
        >
          {Copy.use}
        </Button>
        <Button type="button" variant="outline" onClick={onDiscard}>
          {Copy.discard}
        </Button>
      </div>
    </div>
  );
}

interface ExampleProps {
  examples: string[];
  approved: string[];
  onToggle: (example: string) => void;
}

function ExampleList({ examples, approved, onToggle }: Readonly<ExampleProps>) {
  return (
    <fieldset className="grid gap-2">
      <legend className="pb-1 font-semibold">{Copy.examplesTitle}</legend>
      <p className="text-sm text-muted-foreground">{Copy.examplesHint}</p>
      {examples.length === 0 && <p className="text-sm">{Copy.noExamples}</p>}
      {examples.map((example) => (
        <label key={example} className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
          <input
            type="checkbox"
            checked={approved.includes(example)}
            className="mt-1 size-5 shrink-0 accent-primary"
            onChange={() => {
              onToggle(example);
            }}
          />
          <span>{example}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Summary({ learned }: Readonly<{ learned: LearnedStyle }>) {
  const { style, summary } = learned;
  return (
    <div className="grid gap-2">
      {summary && (
        <>
          <p className="font-semibold">{Copy.summaryTitle}</p>
          <p className="text-sm">{summary}</p>
        </>
      )}
      <p className="font-semibold">{Copy.suggestedTitle}</p>
      <ul className="list-disc pl-5 text-sm">
        <li>{Copy.formality[style.formality]}</li>
        <li>{Copy.emoji[style.emoji]}</li>
        <li>{Copy.length[style.length]}</li>
      </ul>
    </div>
  );
}
