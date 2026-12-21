import { Locale } from '@/i18n/locale';
import { CardSkeleton } from '@/components/ui/skeleton';
import { defineMessages } from '@/i18n/messages';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { notifyError } from '@/lib/notify';
import { ApiError } from '@/lib/api';
import { Route } from '@/routes';
import { LoadError } from '../inbox/query-states';
import { EditorActions, EditorScreen } from '../screens/editor-screen';
import { AssistantCopy as Copy, DEFAULT_ASSISTANT_NAME } from './assistant-copy';
import { AssistantSummaryCopy } from './assistant-model';
import { ChoiceList } from './choice-list';
import { IdentityFields } from './identity-fields';
import { ResumeFields } from './resume-fields';
import {
  useAssistantSettings,
  useSaveAssistantSettings,
  type AssistantSettings,
  type AssistantSettingsView,
} from './settings-api';

const FORBIDDEN = 403;
const BACK = { to: Route.assistant, label: AssistantSummaryCopy.title };

export const EditorIntro = defineMessages({
  [Locale.ptBR]: {
    autonomy: 'Quanto ele faz sozinho e como se apresenta. Você pode mudar quando quiser.',
  },
  [Locale.enUS]: {},
});

const nameOf = (draft: AssistantSettings) => draft.assistantName.trim() || DEFAULT_ASSISTANT_NAME;

function showSaveError(error: Error) {
  const forbidden = error instanceof ApiError && error.status === FORBIDDEN;
  notifyError(forbidden ? Copy.forbidden : Copy.saveFailed);
}

type Fields = (props: {
  draft: AssistantSettings;
  view: AssistantSettingsView;
  onChange: (change: Partial<AssistantSettings>) => void;
}) => ReactNode;

/** One assistant setting per editor; both save the same record and return to the summary. */
function SettingsEditor({
  title,
  intro,
  fields,
}: Readonly<{ title: string; intro: string; fields: Fields }>) {
  const settings = useAssistantSettings();
  return (
    <EditorScreen title={title} intro={intro} back={BACK}>
      {settings.isPending && <CardSkeleton />}
      {settings.isError && (
        <LoadError message={Copy.loadFailed} onRetry={() => void settings.refetch()} />
      )}
      {settings.data && <SettingsForm view={settings.data} fields={fields} />}
    </EditorScreen>
  );
}

const editable = ({
  autonomy,
  identityMode,
  assistantName,
  resumeAfterMinutes,
}: AssistantSettingsView) => ({
  autonomy,
  identityMode,
  assistantName,
  resumeAfterMinutes,
});

/** Only the editable fields: the API refuses anything else. */
function SettingsForm({
  view,
  fields: Fields,
}: Readonly<{ view: AssistantSettingsView; fields: Fields }>) {
  const [draft, setDraft] = useState<AssistantSettings>(() => editable(view));
  const save = useSaveAssistantSettings();
  const navigate = useNavigate();
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(
          { ...draft, assistantName: nameOf(draft) },
          {
            onSuccess: () => {
              toast.success(Copy.saved);
              void navigate(Route.assistant);
            },
            onError: showSaveError,
          },
        );
      }}
    >
      <Fields
        draft={draft}
        view={view}
        onChange={(change) => {
          setDraft({ ...draft, ...change });
        }}
      />
      <EditorActions pending={save.isPending} backTo={Route.assistant} />
    </form>
  );
}

/** Autonomy and the introduction on one screen (owner, 19/12/2026: usability audit). */
const AutonomyFields: Fields = ({ draft, view, onChange }) => (
  <>
    <ChoiceList
      name="autonomy"
      legend={Copy.autonomyLegend}
      choices={Copy.autonomy}
      value={draft.autonomy}
      onChange={(autonomy) => {
        onChange({ autonomy });
      }}
    />
    <ResumeFields
      value={draft.resumeAfterMinutes}
      onChange={(resumeAfterMinutes) => {
        onChange({ resumeAfterMinutes });
      }}
    />
    <IdentityFields draft={draft} professional={view.professionalName} onChange={onChange} />
  </>
);

export function AutonomyEditor() {
  return (
    <SettingsEditor
      title={AssistantSummaryCopy.autonomyAndIdentity}
      intro={EditorIntro.autonomy}
      fields={AutonomyFields}
    />
  );
}
