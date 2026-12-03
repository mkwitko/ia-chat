import { useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { ANAMNESIS_MAX_QUESTION_CHARS, QuestionKind } from './anamnesis-api';
import { AnamnesisCopy as Copy } from './anamnesis-copy';
import { IconButton } from './playbook-screen';
import { optionLines, type QuestionsApi } from './use-questions';

// One question of the anamnesis editor (H-81): on/off, text, answer type, options, order.

const KINDS = [QuestionKind.text, QuestionKind.yesNo, QuestionKind.choice] as const;
const NEW_LINE = '\n';
const SELECT =
  'h-11 rounded-lg border bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring';

interface RowProps {
  question: QuestionsApi['list'][number];
  index: number;
  questions: QuestionsApi;
}

export function QuestionRow({ question, index, questions }: Readonly<RowProps>) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl bg-card p-3 shadow-card">
      <input
        type="checkbox"
        className="mt-3 size-5 accent-primary"
        aria-label={Copy.questionOn(index)}
        checked={question.enabled}
        onChange={(event) => {
          questions.change(index, { enabled: event.target.checked });
        }}
      />
      <div className="grid gap-2">
        <Textarea
          aria-label={Copy.questionLabel(index)}
          rows={2}
          value={question.text}
          maxLength={ANAMNESIS_MAX_QUESTION_CHARS}
          placeholder={Copy.placeholder}
          className={
            question.enabled
              ? 'min-h-14 field-sizing-content'
              : 'min-h-14 field-sizing-content text-muted-foreground line-through'
          }
          onChange={(event) => {
            questions.change(index, { text: event.target.value });
          }}
        />
        <KindSelect question={question} index={index} questions={questions} />
        {question.kind === QuestionKind.choice && (
          <OptionsField index={index} questions={questions} initial={question.options} />
        )}
      </div>
      <RowControls index={index} questions={questions} />
    </div>
  );
}

function KindSelect({ question, index, questions }: Readonly<RowProps>) {
  return (
    <select
      aria-label={Copy.kindLabel(index)}
      className={SELECT}
      value={question.kind}
      onChange={(event) => {
        const kind = KINDS.find((value) => value === event.target.value);
        if (kind) questions.change(index, { kind });
      }}
    >
      {KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {Copy.kinds[kind]}
        </option>
      ))}
    </select>
  );
}

function OptionsField({
  index,
  questions,
  initial,
}: Readonly<Omit<RowProps, 'question'> & { initial: string[] }>) {
  // The raw text keeps the line being typed; the list sent drops blanks.
  const [raw, setRaw] = useState(initial.join(NEW_LINE));
  return (
    <label className="grid gap-1 text-sm">
      <Textarea
        aria-label={Copy.optionsLabel(index)}
        rows={3}
        value={raw}
        className="min-h-20 field-sizing-content"
        onChange={(event) => {
          setRaw(event.target.value);
          questions.change(index, { options: optionLines(event.target.value) });
        }}
      />
      <span className="text-muted-foreground">{Copy.optionsHint}</span>
    </label>
  );
}

function RowControls({ index, questions }: Readonly<Omit<RowProps, 'question'>>) {
  return (
    <div className="col-start-2 flex justify-end gap-1">
      <IconButton
        label={Copy.up(index)}
        disabled={index === 0}
        onClick={() => {
          questions.move(index, -1);
        }}
      >
        <ArrowUp />
      </IconButton>
      <IconButton
        label={Copy.down(index)}
        disabled={index === questions.list.length - 1}
        onClick={() => {
          questions.move(index, 1);
        }}
      >
        <ArrowDown />
      </IconButton>
      <IconButton
        label={Copy.remove(index)}
        onClick={() => {
          questions.remove(index);
        }}
      >
        <Trash2 />
      </IconButton>
    </div>
  );
}
