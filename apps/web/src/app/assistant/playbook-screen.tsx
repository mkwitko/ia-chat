import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { useOnboarding } from '../onboarding/onboarding-api';
import { EditorScreen } from '../screens/editor-screen';
import { FormActions } from '../setup/fields';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import { PlaybookCopy as Copy } from './playbook-copy';
import { PlaybookTemplate, templateSteps } from './playbook-defaults';
import { EmptyFlow, StepsFlow } from './playbook-flow';
import { PlaybookExplainer, PlaybookPreview, PlaybookTemplates } from './playbook-guide';
import {
  PLAYBOOK_MAX_STEPS,
  usePlaybook,
  useSavePlaybook,
  type PlaybookStep,
} from './playbook-api';
import { specialtyGroup, type SpecialtyGroup } from './specialty-group';
import { followed, useSteps, type StepsApi } from './use-steps';

const stepsOf = (texts: readonly string[]): PlaybookStep[] =>
  texts.map((text) => ({ text, enabled: true }));

/** H-77: the default roteiro of the owner's area, every step on. */
export function readyPlaybook(specialty: string | null | undefined): PlaybookStep[] {
  return stepsOf(templateSteps(PlaybookTemplate.area, specialtyGroup(specialty)));
}

/** H-77, "Roteiro de atendimento": ordered steps the assistant follows, below the rules. */
export function PlaybookScreen() {
  const playbook = usePlaybook();
  const onboarding = useOnboarding();
  const ready = playbook.data && onboarding.data;
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
    >
      {!ready && !playbook.isError && <CardSkeleton />}
      {playbook.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void playbook.refetch()} />
      )}
      {ready && (
        <PlaybookForm
          saved={playbook.data.steps}
          group={specialtyGroup(onboarding.data.specialty)}
        />
      )}
    </EditorScreen>
  );
}

function PlaybookForm({
  saved,
  group,
}: Readonly<{ saved: PlaybookStep[] | null; group: SpecialtyGroup }>) {
  const steps = useSteps(saved ?? stepsOf(templateSteps(PlaybookTemplate.area, group)));
  const save = useSavePlaybook();
  const pick = (template: PlaybookTemplate) => {
    steps.reset(stepsOf(templateSteps(template, group)));
    toast.success(Copy.templateApplied);
  };
  return (
    <form
      className="grid gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(steps.cleaned(), feedback);
      }}
    >
      <PlaybookExplainer fresh={saved === null} />
      <PlaybookTemplates group={group} onPick={pick} />
      <StepsSection
        steps={steps}
        onTemplate={() => {
          pick(PlaybookTemplate.area);
        }}
      />
      <PlaybookPreview texts={followed(steps.list)} />
      <div>
        <FormActions pending={save.isPending} />
      </div>
    </form>
  );
}

function StepsSection({
  steps,
  onTemplate,
}: Readonly<{ steps: StepsApi; onTemplate: () => void }>) {
  const count = steps.list.length;
  const full = count >= PLAYBOOK_MAX_STEPS;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg">{Copy.stepsHeading(count, PLAYBOOK_MAX_STEPS)}</h2>
      {count === 0 ? (
        <EmptyFlow onTemplate={onTemplate} onAdd={steps.add} />
      ) : (
        <>
          <StepsFlow steps={steps} />
          <div className="grid gap-2">
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              disabled={full}
              onClick={steps.add}
            >
              <Plus aria-hidden="true" />
              {Copy.add}
            </Button>
            {full && (
              <p className="text-sm text-muted-foreground">{Copy.full(PLAYBOOK_MAX_STEPS)}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
