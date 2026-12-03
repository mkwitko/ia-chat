import { useState } from 'react';
import { ChoiceList } from '../assistant/choice-list';
import { AreaField, TextField } from './fields';
import type { Tone } from './setup-api';
import { SignatureMode } from './setup-api';
import { ToneCopy as Copy } from './setup-copy';

// H-70: reply length, own expressions, never-words, signature, outside hours, booking style.

type Answers = Tone['answers'];
interface Props {
  answers: Answers;
  onChange: (answers: Answers) => void;
}

const MAX_SIGNATURE = 80;
const WORD_ROWS = 3;
const MAX_WORDS = 20;
const MAX_WORD = 60;
const LINES = /\r?\n|,/;

const wordsOf = (text: string) =>
  text
    .split(LINES)
    .map((word) => word.trim().slice(0, MAX_WORD))
    .filter(Boolean)
    .slice(0, MAX_WORDS);

type Set = (change: Partial<Answers>) => void;

export function ToneOptions({ answers, onChange }: Readonly<Props>) {
  const set: Set = (change) => {
    onChange({ ...answers, ...change });
  };
  return (
    <>
      <WritingOptions answers={answers} set={set} />
      <SignatureOptions answers={answers} set={set} />
      <ChoiceList
        name="outside-hours"
        legend={Copy.outsideLegend}
        choices={Copy.outside}
        value={answers.outsideHours}
        onChange={(outsideHours) => {
          set({ outsideHours });
        }}
      />
      <ChoiceList
        name="booking-invite"
        legend={Copy.inviteLegend}
        choices={Copy.invite}
        value={answers.bookingInvite}
        onChange={(bookingInvite) => {
          set({ bookingInvite });
        }}
      />
    </>
  );
}

function WritingOptions({ answers, set }: Readonly<{ answers: Answers; set: Set }>) {
  return (
    <>
      <ChoiceList
        name="length"
        legend={Copy.lengthLegend}
        choices={Copy.length}
        value={answers.length}
        onChange={(length) => {
          set({ length });
        }}
      />
      <Words
        id="tone-expressions"
        label={Copy.expressions}
        placeholder={Copy.expressionsPlaceholder}
        value={answers.expressions}
        onCommit={(expressions) => {
          set({ expressions });
        }}
      />
      <Words
        id="tone-never"
        label={Copy.neverWords}
        hint={Copy.neverWordsHint}
        value={answers.neverWords}
        onCommit={(neverWords) => {
          set({ neverWords });
        }}
      />
    </>
  );
}

function SignatureOptions({ answers, set }: Readonly<{ answers: Answers; set: Set }>) {
  return (
    <>
      <ChoiceList
        name="signature"
        legend={Copy.signatureLegend}
        choices={Copy.signature}
        value={answers.signature}
        onChange={(signature) => {
          set({ signature });
        }}
      />
      {answers.signature === SignatureMode.name && (
        <TextField
          id="tone-signature"
          label={Copy.signatureName}
          value={answers.signatureName}
          maxLength={MAX_SIGNATURE}
          onChange={(signatureName) => {
            set({ signatureName });
          }}
        />
      )}
    </>
  );
}

interface WordsProps {
  id: string;
  label: string;
  value: string[];
  onCommit: (words: string[]) => void;
  hint?: string | undefined;
  placeholder?: string | undefined;
}

/** One word or expression per line; the list is read when the field loses focus. */
function Words({ id, label, value, onCommit, hint, placeholder }: Readonly<WordsProps>) {
  const [text, setText] = useState(value.join('\n'));
  return (
    <div
      onBlur={() => {
        onCommit(wordsOf(text));
      }}
    >
      <AreaField
        id={id}
        label={label}
        {...(hint ? { hint } : {})}
        {...(placeholder ? { placeholder } : {})}
        value={text}
        onChange={setText}
        rows={WORD_ROWS}
      />
    </div>
  );
}
