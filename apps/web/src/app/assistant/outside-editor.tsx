import { useState } from 'react';
import { Label } from '@/components/ui/label';
import { Route } from '@/routes';
import { useProfileEditor } from '../clinic/use-profile-editor';
import { ListSkeleton, LoadError } from '../inbox/query-states';
import { OutsideAnswer, type BusinessProfile, type ProfileView } from '../profile/profile-api';
import { EditorActions, EditorScreen } from '../screens/editor-screen';
import { AreaField } from '../setup/fields';
import { CommonCopy } from '../setup/setup-copy';
import { AssistantSummaryCopy } from './assistant-model';
import { OUTSIDE_LABEL, OUTSIDE_LIMIT, OutsideCopy as Copy, outsideOf } from './outside-copy';

const BACK = { to: Route.assistant, label: AssistantSummaryCopy.title };

/** Assistente › Assuntos pessoais e vendedores (H-312). */
export function OutsideEditor() {
  const { profile, submit, pending } = useProfileEditor(Route.assistant);
  return (
    <EditorScreen title={Copy.title} intro={Copy.intro} back={BACK}>
      {profile.isPending && <ListSkeleton />}
      {profile.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void profile.refetch()} />
      )}
      {profile.data && <OutsideForm initial={profile.data} pending={pending} onSave={submit} />}
    </EditorScreen>
  );
}

interface FormProps {
  initial: ProfileView;
  pending: boolean;
  onSave: (view: ProfileView) => void;
}

function OutsideForm({ initial, pending, onSave }: Readonly<FormProps>) {
  const [view, setView] = useState(initial);
  const change = (changed: Partial<BusinessProfile>) => {
    setView({ ...view, profile: { ...view.profile, ...changed } });
  };
  return (
    <form
      className="grid grid-cols-1 gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(view);
      }}
    >
      <Answers profile={view.profile} onChange={change} />
      <AreaField
        id="outside-text"
        label={Copy.text}
        hint={Copy.textHint}
        placeholder={Copy.textPlaceholder}
        value={view.profile.outsideText ?? ''}
        onChange={(outsideText) => {
          change({ outsideText });
        }}
        maxLength={OUTSIDE_LIMIT}
      />
      <EditorActions pending={pending} backTo={Route.assistant} />
    </form>
  );
}

function Answers({
  profile,
  onChange,
}: Readonly<{ profile: BusinessProfile; onChange: (changed: Partial<BusinessProfile>) => void }>) {
  const now = outsideOf(profile);
  return (
    <>
      <AnswerSelect
        id="outside-personal"
        label={Copy.personal}
        hint={Copy.personalHint}
        value={now.personalMatters}
        onChange={(personalMatters) => {
          onChange({ personalMatters });
        }}
      />
      <AnswerSelect
        id="outside-sales"
        label={Copy.sales}
        hint={Copy.salesHint}
        value={now.salesOffers}
        onChange={(salesOffers) => {
          onChange({ salesOffers });
        }}
      />
    </>
  );
}

interface SelectProps {
  id: string;
  label: string;
  hint: string;
  value: OutsideAnswer;
  onChange: (value: OutsideAnswer) => void;
}

function AnswerSelect({ id, label, hint, value, onChange }: Readonly<SelectProps>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        aria-describedby={`${id}-hint`}
        className="h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base"
        value={value}
        onChange={(event) => {
          const chosen = Object.values(OutsideAnswer).find((one) => one === event.target.value);
          if (chosen) onChange(chosen);
        }}
      >
        {Object.values(OutsideAnswer).map((one) => (
          <option key={one} value={one}>
            {OUTSIDE_LABEL[one]}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
