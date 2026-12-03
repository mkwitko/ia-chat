import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { QuestionKind, YES_NO, type Question } from '../assistant/anamnesis-api';
import { ProgressBar } from '../screens/progress-bar';
import { PublicAnamnesisCopy as Copy } from './anamnesis-copy';
import type { Answers } from './anamnesis-page';

// H-81: consent first, then one question at a time; every question can be skipped, or all of
// them ("Prefiro não responder", which sends nothing but the refusal).

const CONSENT = -1;
const MAX_ANSWER = 500;

interface StepsProps {
  business: string;
  questions: Question[];
  pending: boolean;
  failed: boolean;
  onSend: (answers: Answers) => void;
}

export function AnamnesisSteps(props: Readonly<StepsProps>) {
  const { questions, onSend } = props;
  const [step, setStep] = useState(CONSENT);
  const [answers, setAnswers] = useState<Answers>(() => questions.map(() => null));
  const question = questions[step];
  if (step === CONSENT || !question)
    return (
      <Consent
        business={props.business}
        pending={props.pending}
        onStart={() => {
          setStep(0);
        }}
        onDecline={() => {
          onSend(questions.map(() => null));
        }}
      />
    );
  const answer = (value: string | null) => {
    const next = answers.map((old, index) => (index === step ? value : old));
    setAnswers(next);
    if (step === questions.length - 1) onSend(next);
    else setStep(step + 1);
  };
  return (
    <QuestionStep
      key={step}
      question={question}
      position={{ index: step, total: questions.length }}
      initial={answers[step] ?? null}
      pending={props.pending}
      failed={props.failed}
      onAnswer={answer}
      onBack={() => {
        setStep(step - 1);
      }}
    />
  );
}

interface StepProps {
  question: Question;
  position: { index: number; total: number };
  initial: string | null;
  pending: boolean;
  failed: boolean;
  onAnswer: (value: string | null) => void;
  onBack: () => void;
}

function QuestionStep({
  question,
  position,
  initial,
  pending,
  failed,
  onAnswer,
  onBack,
}: Readonly<StepProps>) {
  const { index, total } = position;
  return (
    <div className="grid gap-5">
      <ProgressBar value={index + 1} total={total} label={Copy.progress(index + 1, total)} />
      <p className="text-lg font-semibold text-pretty">{question.text}</p>
      <AnswerInput
        question={question}
        initial={initial}
        last={index === total - 1}
        pending={pending}
        onAnswer={onAnswer}
      />
      {failed && <p className="text-sm text-danger">{Copy.failed}</p>}
      <StepNav
        pending={pending}
        onBack={onBack}
        onSkip={() => {
          onAnswer(null);
        }}
      />
    </div>
  );
}

function StepNav({
  pending,
  onBack,
  onSkip,
}: Readonly<{ pending: boolean; onBack: () => void; onSkip: () => void }>) {
  return (
    <div className="flex justify-between gap-2">
      <Button type="button" variant="ghost" onClick={onBack}>
        {Copy.back}
      </Button>
      <Button type="button" variant="ghost" disabled={pending} onClick={onSkip}>
        {Copy.skip}
      </Button>
    </div>
  );
}

function Consent({
  business,
  pending,
  onStart,
  onDecline,
}: Readonly<{ business: string; pending: boolean; onStart: () => void; onDecline: () => void }>) {
  return (
    <div className="grid gap-4">
      <p className="text-pretty">{Copy.consent(business)}</p>
      <p className="flex gap-3 rounded-xl bg-jade-soft p-4 text-sm text-jade-ink">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        {Copy.privacy}
      </p>
      <Button type="button" size="lg" onClick={onStart}>
        {Copy.start}
      </Button>
      <Button type="button" variant="ghost" pending={pending} onClick={onDecline}>
        {Copy.decline}
      </Button>
    </div>
  );
}

interface InputProps {
  question: Question;
  initial: string | null;
  last: boolean;
  pending: boolean;
  onAnswer: (value: string | null) => void;
}

function AnswerInput({ question, initial, last, pending, onAnswer }: Readonly<InputProps>) {
  const [text, setText] = useState(initial ?? '');
  if (question.kind !== QuestionKind.text)
    return (
      <ChoiceAnswer question={question} initial={initial} pending={pending} onAnswer={onAnswer} />
    );
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer(text.trim() || null);
      }}
    >
      <Textarea
        aria-label={Copy.answerLabel}
        rows={3}
        maxLength={MAX_ANSWER}
        value={text}
        className="min-h-24 field-sizing-content"
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <Button type="submit" size="lg" pending={pending}>
        {last ? Copy.finish : Copy.next}
      </Button>
    </form>
  );
}

function ChoiceAnswer({
  question,
  initial,
  pending,
  onAnswer,
}: Readonly<Omit<InputProps, 'last'>>) {
  const options = question.kind === QuestionKind.yesNo ? YES_NO : question.options;
  return (
    <div className="grid gap-2">
      {options.map((option) => (
        <Button
          key={option}
          type="button"
          variant={initial === option ? 'default' : 'outline'}
          size="lg"
          disabled={pending}
          onClick={() => {
            onAnswer(option);
          }}
        >
          {option}
        </Button>
      ))}
    </div>
  );
}
