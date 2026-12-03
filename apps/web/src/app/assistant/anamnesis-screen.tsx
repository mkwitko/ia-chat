import { useId, useState } from 'react';
import { Link2, Plus, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { Route } from '@/routes';
import { SwitchRow } from '../growth/switch-row';
import { LoadError } from '../inbox/query-states';
import { useOnboarding } from '../onboarding/onboarding-api';
import { EditorScreen } from '../screens/editor-screen';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { RiseItem } from '../screens/rise';
import { FormActions } from '../setup/fields';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import {
  ANAMNESIS_MAX_QUESTIONS,
  Trigger,
  useAnamnesis,
  useSaveAnamnesis,
  type AnamnesisView,
  type Question,
} from './anamnesis-api';
import { AnamnesisCopy as Copy } from './anamnesis-copy';
import { ANAMNESIS_TEMPLATES } from './anamnesis-templates';
import { QuestionRow } from './question-row';
import { specialtyGroup } from './specialty-group';
import { cleanedQuestions, missingOptions, useQuestions, type QuestionsApi } from './use-questions';

/** H-81: the ready questionnaire of the owner's area. */
export const readyQuestions = (specialty: string | null | undefined): Question[] =>
  ANAMNESIS_TEMPLATES[specialtyGroup(specialty)].map((question) => ({ ...question }));

/** H-81, "Anamnese": off by default; the questions and when the client gets them. */
export function AnamnesisScreen() {
  const anamnesis = useAnamnesis();
  const onboarding = useOnboarding();
  const ready = anamnesis.data && onboarding.data;
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
    >
      {!ready && !anamnesis.isError && <CardSkeleton />}
      {anamnesis.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void anamnesis.refetch()} />
      )}
      {ready && (
        <AnamnesisForm
          saved={anamnesis.data}
          fallback={readyQuestions(onboarding.data.specialty)}
        />
      )}
    </EditorScreen>
  );
}

function AnamnesisForm({
  saved,
  fallback,
}: Readonly<{ saved: AnamnesisView; fallback: Question[] }>) {
  const [enabled, setEnabled] = useState(saved.enabled);
  const [trigger, setTrigger] = useState(saved.trigger);
  const questions = useQuestions(saved.questions ?? fallback);
  const save = useSaveAnamnesis();
  const incomplete = missingOptions(questions.list);
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ enabled, trigger, questions: cleanedQuestions(questions.list) }, feedback);
      }}
    >
      <SwitchHeader enabled={enabled} onChange={setEnabled} />
      <TriggerCards value={trigger} onChange={setTrigger} />
      <p className="flex gap-3 rounded-xl bg-jade-soft p-4 text-sm text-jade-ink">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        {saved.questions ? Copy.privacyNote : `${Copy.ready} ${Copy.privacyNote}`}
      </p>
      <QuestionsSection questions={questions} fallback={fallback} />
      {incomplete && <p className="text-sm text-danger">{Copy.needsOptions}</p>}
      <div>
        <FormActions pending={save.isPending} disabled={incomplete} />
      </div>
    </form>
  );
}

function SwitchHeader({
  enabled,
  onChange,
}: Readonly<{ enabled: boolean; onChange: (value: boolean) => void }>) {
  const id = useId();
  return (
    <header className="grid justify-items-center gap-2 text-center sm:flex sm:items-center sm:gap-6 sm:text-left">
      <EmptyArtDrawing art={EmptyArt.clipboard} />
      <div className="w-full text-left">
        <SwitchRow
          id={id}
          label={Copy.switchLabel}
          hint={Copy.switchHint}
          checked={enabled}
          onChange={onChange}
        />
      </div>
    </header>
  );
}

function QuestionsSection({
  questions,
  fallback,
}: Readonly<{ questions: QuestionsApi; fallback: Question[] }>) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.questionsHeading}</h2>
      <ol className="grid gap-3">
        {questions.list.map((question, index) => (
          <RiseItem key={question.key} index={index}>
            <QuestionRow question={question} index={index} questions={questions} />
          </RiseItem>
        ))}
      </ol>
      <ListActions
        questions={questions}
        onReset={() => {
          questions.reset(fallback);
        }}
      />
    </section>
  );
}

const TRIGGERS = [
  {
    value: Trigger.afterFirstBooking,
    icon: Sparkles,
    label: Copy.afterBooking,
    hint: Copy.afterBookingHint,
  },
  { value: Trigger.linkOnly, icon: Link2, label: Copy.linkOnly, hint: Copy.linkOnlyHint },
] as const;

function TriggerCards({
  value,
  onChange,
}: Readonly<{ value: Trigger; onChange: (value: Trigger) => void }>) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-3 text-lg">{Copy.whenHeading}</legend>
      {TRIGGERS.map((option) => (
        <label
          key={option.value}
          className={cn(
            'flex cursor-pointer gap-3 rounded-xl border-2 p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ring',
            value === option.value
              ? 'border-primary bg-jade-soft'
              : 'border-transparent bg-card shadow-card',
          )}
        >
          <input
            type="radio"
            name="anamnesis-trigger"
            className="sr-only"
            checked={value === option.value}
            onChange={() => {
              onChange(option.value);
            }}
          />
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-jade text-jade-ink">
            <option.icon className="size-5" aria-hidden="true" />
          </span>
          <span className="grid gap-1">
            <span className="text-sm font-semibold">{option.label}</span>
            <span className="text-sm text-muted-foreground">{option.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function ListActions({
  questions,
  onReset,
}: Readonly<{ questions: QuestionsApi; onReset: () => void }>) {
  const full = questions.list.length >= ANAMNESIS_MAX_QUESTIONS;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={full} onClick={questions.add}>
          <Plus aria-hidden="true" />
          {Copy.add}
        </Button>
        <Button type="button" variant="ghost" onClick={onReset}>
          <RotateCcw aria-hidden="true" />
          {Copy.reset}
        </Button>
      </div>
      {full && (
        <p className="text-sm text-muted-foreground">{Copy.full(ANAMNESIS_MAX_QUESTIONS)}</p>
      )}
    </div>
  );
}
