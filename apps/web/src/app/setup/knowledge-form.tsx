import { useId, useState } from 'react';
import { AreaField, FormActions, TextField } from './fields';
import { hasBlank } from './faq-library-data';
import { LibraryCopy } from './faq-library-copy';
import type { KnowledgeInput } from './setup-api';
import { KnowledgeCopy as Copy } from './setup-copy';

const MAX_QUESTION = 300;
const MAX_ANSWER = 2000;

interface KnowledgeFormProps {
  onRemove?: (() => void) | undefined;
  initial?: KnowledgeInput;
  pending: boolean;
  onSubmit: (input: KnowledgeInput) => void;
  onCancel: () => void;
  saveLabel?: string;
}

export function KnowledgeForm(props: Readonly<KnowledgeFormProps>) {
  const { initial, pending, onSubmit, onCancel, onRemove, saveLabel } = props;
  const [question, setQuestion] = useState(initial?.question ?? '');
  const [answer, setAnswer] = useState(initial?.answer ?? '');
  // H-77: a library answer keeps its [blanks] until the professional fills them.
  const blank = hasBlank(answer);
  return (
    <form
      className="grid gap-4 rounded-xl bg-card shadow-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ question, answer });
      }}
    >
      <Fields question={question} answer={answer} blank={blank} set={{ setQuestion, setAnswer }} />
      <FormActions
        pending={pending}
        disabled={blank}
        onCancel={onCancel}
        onRemove={onRemove}
        {...(saveLabel ? { saveLabel } : {})}
      />
    </form>
  );
}

interface FieldsProps {
  question: string;
  answer: string;
  blank: boolean;
  set: { setQuestion: (value: string) => void; setAnswer: (value: string) => void };
}

function Fields({ question, answer, blank, set }: Readonly<FieldsProps>) {
  const id = useId();
  return (
    <>
      <TextField
        id={`${id}-question`}
        label={Copy.question}
        value={question}
        onChange={set.setQuestion}
        required
        maxLength={MAX_QUESTION}
        placeholder={Copy.questionPlaceholder}
      />
      <AreaField
        id={`${id}-answer`}
        label={Copy.answer}
        value={answer}
        onChange={set.setAnswer}
        required
        maxLength={MAX_ANSWER}
        placeholder={Copy.answerPlaceholder}
        {...(blank ? { hint: LibraryCopy.fillBlank } : {})}
      />
    </>
  );
}
