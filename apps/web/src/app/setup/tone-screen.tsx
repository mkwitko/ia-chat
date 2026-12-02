import { useState } from 'react';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { ChoiceList } from '../assistant/choice-list';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { AreaField, FormActions, TextField } from './fields';
import { feedback } from './feedback';
import { useSaveTone, useTone, type Tone } from './setup-api';
import { ToneLearn } from './tone-learn';
import { ToneOptions } from './tone-options';
import { ToneSuggest } from './tone-suggest';
import { CommonCopy, ToneCopy as Copy } from './setup-copy';

const MAX_EXAMPLES = 15;
const LINE = /\r?\n/;
const NEWLINE = '\n';

/** Spec 04, "Tom de voz": four questions and real messages. */
export function ToneScreen() {
  const tone = useTone();
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
    >
      {tone.isPending && <CardSkeleton />}
      {tone.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void tone.refetch()} />
      )}
      {tone.data && <ToneForm initial={tone.data} />}
    </EditorScreen>
  );
}

const examplesOf = (text: string) =>
  text
    .split(LINE)
    .map((line) => line.trim())
    .filter(Boolean);

function ToneForm({ initial }: Readonly<{ initial: Tone }>) {
  const [draft, setDraft] = useState(initial);
  const [examples, setExamples] = useState(initial.examples.join(NEWLINE));
  const save = useSaveTone();
  const update = (change: Partial<Tone>) => {
    setDraft({ ...draft, ...change });
  };
  const submit = () => {
    save.mutate({ ...draft, examples: examplesOf(examples).slice(0, MAX_EXAMPLES) }, feedback);
  };
  return (
    <form
      className="grid gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="px-4 text-muted-foreground md:px-0">{Copy.intro}</p>
      <ToneLearn
        onUse={(style, learned) => {
          update({ answers: { ...draft.answers, ...style } });
          setExamples(learned.join(NEWLINE));
        }}
      />
      <ToneFields draft={draft} update={update} />
      <ExamplesField value={examples} onChange={setExamples} />
      <div>
        <FormActions pending={save.isPending} />
      </div>
    </form>
  );
}

function ToneFields({
  draft,
  update,
}: Readonly<{ draft: Tone; update: (change: Partial<Tone>) => void }>) {
  const setAnswers = (answers: Tone['answers']) => {
    update({ answers });
  };
  return (
    <>
      <ToneSuggest
        onAccept={(answers) => {
          setAnswers({ ...draft.answers, ...answers });
        }}
      />
      <NameField
        value={draft.professionalName}
        onChange={(professionalName) => {
          update({ professionalName });
        }}
      />
      <ToneAnswers answers={draft.answers} onChange={setAnswers} />
      <ToneOptions answers={draft.answers} onChange={setAnswers} />
    </>
  );
}

type Answers = Tone['answers'];
interface AnswersProps {
  answers: Answers;
  onChange: (answers: Answers) => void;
}

function ToneChoices({ answers, onChange }: Readonly<AnswersProps>) {
  return (
    <>
      <ChoiceList
        name="formality"
        legend={Copy.formalityLegend}
        choices={Copy.formality}
        value={answers.formality}
        onChange={(formality) => {
          onChange({ ...answers, formality });
        }}
      />
      <ChoiceList
        name="emoji"
        legend={Copy.emojiLegend}
        choices={Copy.emoji}
        value={answers.emoji}
        onChange={(emoji) => {
          onChange({ ...answers, emoji });
        }}
      />
    </>
  );
}

function ToneGreetings({ answers, onChange }: Readonly<AnswersProps>) {
  return (
    <div className="grid gap-4">
      <TextField
        id="tone-greeting"
        label={Copy.greeting}
        value={answers.greeting}
        onChange={(greeting) => {
          onChange({ ...answers, greeting });
        }}
        maxLength={120}
        placeholder={Copy.greetingPlaceholder}
      />
      <TextField
        id="tone-farewell"
        label={Copy.farewell}
        value={answers.farewell}
        onChange={(farewell) => {
          onChange({ ...answers, farewell });
        }}
        maxLength={120}
        placeholder={Copy.farewellPlaceholder}
      />
    </div>
  );
}

function ExamplesField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (value: string) => void }>) {
  return (
    <div className="grid gap-2">
      <AreaField
        id="tone-examples"
        label={Copy.examples}
        value={value}
        onChange={onChange}
        className="min-h-48"
        hint={Copy.examplesHint}
      />
      <p className="text-sm tabular-nums" aria-live="polite">
        {Copy.examplesCount(examplesOf(value).length)}
      </p>
    </div>
  );
}

function ToneAnswers(props: Readonly<AnswersProps>) {
  return (
    <>
      <ToneChoices {...props} />
      <ToneGreetings {...props} />
    </>
  );
}

function NameField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (value: string) => void }>) {
  return (
    <div>
      <TextField
        id="tone-name"
        label={Copy.name}
        value={value}
        onChange={onChange}
        required
        maxLength={80}
        placeholder={Copy.namePlaceholder}
      />
    </div>
  );
}
