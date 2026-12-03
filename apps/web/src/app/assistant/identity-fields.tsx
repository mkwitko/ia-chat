import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AssistantCopy as Copy, DEFAULT_ASSISTANT_NAME, introPreview } from './assistant-copy';
import { EmptyArt } from '../screens/empty-art';
import { ChoiceList } from './choice-list';
import { IdentityMode, type AssistantSettings } from './settings-api';

const NAME_FIELD = 'assistant-name';
const NAME_MAX = 40; // same limit as the API

const ART: Record<IdentityMode, EmptyArt> = {
  [IdentityMode.assistant]: EmptyArt.identityAssistant,
  [IdentityMode.clinic]: EmptyArt.identityClinic,
  [IdentityMode.professional]: EmptyArt.identityProfessional,
};

const nameOf = (draft: AssistantSettings) => draft.assistantName.trim() || DEFAULT_ASSISTANT_NAME;

interface IdentityFieldsProps {
  draft: AssistantSettings;
  professional: string;
  onChange: (change: Partial<AssistantSettings>) => void;
}

/** Spec 01, identity modes: how the assistant introduces itself, with a preview of the message. */
export function IdentityFields({ draft, professional, onChange }: Readonly<IdentityFieldsProps>) {
  const intro = introPreview(draft.identityMode, nameOf(draft), professional);
  const choices = Copy.identity.map((choice) => ({
    ...choice,
    art: ART[choice.value],
    detail: <IdentityDetail intro={intro} risky={choice.value === IdentityMode.professional} />,
  }));
  return (
    <div className="grid gap-4">
      <ChoiceList
        name="identity"
        legend={Copy.identityLegend}
        choices={choices}
        value={draft.identityMode}
        onChange={(identityMode) => {
          onChange({ identityMode });
        }}
      />
      {draft.identityMode === IdentityMode.assistant && (
        <NameField
          value={draft.assistantName}
          onChange={(assistantName) => {
            onChange({ assistantName });
          }}
        />
      )}
      <p className="text-sm text-muted-foreground">{Copy.truthNote}</p>
    </div>
  );
}

function IdentityDetail({ intro, risky }: Readonly<{ intro: string; risky: boolean }>) {
  return (
    <div className="grid gap-2 pt-1 text-sm">
      <p className="text-muted-foreground">{Copy.previewLabel}</p>
      <p className="max-w-md justify-self-start rounded-2xl rounded-bl-md bg-jade-soft px-4 py-3 text-base">
        {intro}
      </p>
      {risky && <p className="rounded-xl bg-attention-soft px-4 py-3">{Copy.professionalRisk}</p>}
    </div>
  );
}

function NameField({
  value,
  onChange,
}: Readonly<{ value: string; onChange: (v: string) => void }>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={NAME_FIELD}>{Copy.nameLabel}</Label>
      <Input
        id={NAME_FIELD}
        maxLength={NAME_MAX}
        value={value === DEFAULT_ASSISTANT_NAME ? '' : value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <p className="text-sm text-muted-foreground">{Copy.nameHint}</p>
    </div>
  );
}
