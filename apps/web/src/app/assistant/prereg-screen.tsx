import { useState } from 'react';
import { Link } from 'react-router';
import { ShieldCheck } from 'lucide-react';
import { CardSkeleton } from '@/components/ui/skeleton';
import { Route } from '@/routes';
import { FeatureKey, useFeatures, useSaveFeature } from '../features/features-api';
import { SwitchRow } from '../growth/switch-row';
import { LoadError } from '../inbox/query-states';
import { EditorScreen } from '../screens/editor-screen';
import { FormActions } from '../setup/fields';
import { feedback } from '../setup/feedback';
import { CommonCopy } from '../setup/setup-copy';
import {
  PreregField,
  usePreregistration,
  useSavePreregistration,
  type PreregView,
} from './prereg-api';
import { PreregCopy as Copy } from './prereg-copy';

const ORDER: readonly PreregField[] = Object.values(PreregField);

/** H-110: the owner's switch and the fields the assistant may ask a new patient. */
export function PreregScreen() {
  const prereg = usePreregistration();
  const features = useFeatures();
  const state = features.data?.features.find(
    (s) => s.feature === FeatureKey.patientPreregistration,
  );
  return (
    <EditorScreen
      title={Copy.title}
      intro={Copy.intro}
      back={{ to: Route.assistant, label: CommonCopy.assistant }}
    >
      {(prereg.isPending || features.isPending) && <CardSkeleton />}
      {prereg.isError && (
        <LoadError message={CommonCopy.loadFailed} onRetry={() => void prereg.refetch()} />
      )}
      {prereg.data && state && !state.included && (
        <p className="text-sm">
          {Copy.notInPlan}{' '}
          <Link to={Route.billing} className="font-medium underline underline-offset-4">
            {Copy.seePlans}
          </Link>
        </p>
      )}
      {prereg.data && state?.included && <PreregForm saved={prereg.data} enabled={state.enabled} />}
    </EditorScreen>
  );
}

function PreregForm({ saved, enabled }: Readonly<{ saved: PreregView; enabled: boolean }>) {
  const [fields, setFields] = useState<readonly PreregField[]>(saved.fields);
  const save = useSavePreregistration();
  const feature = useSaveFeature();
  const toggle = (field: PreregField, on: boolean) => {
    setFields((current) => (on ? [...current, field] : current.filter((one) => one !== field)));
  };
  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ fields: ORDER.filter((field) => fields.includes(field)) }, feedback);
      }}
    >
      <SwitchRow
        id="prereg-enabled"
        label={Copy.switchLabel}
        hint={Copy.switchHint}
        checked={enabled}
        disabled={feature.isPending}
        onChange={(on) => {
          feature.mutate({ feature: FeatureKey.patientPreregistration, enabled: on }, feedback);
        }}
      />
      <FieldSwitches fields={fields} onToggle={toggle} />
      <p className="flex gap-3 rounded-xl bg-jade-soft p-4 text-sm text-jade-ink">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        {Copy.privacyNote}
      </p>
      <div>
        <FormActions pending={save.isPending} />
      </div>
    </form>
  );
}

function FieldSwitches({
  fields,
  onToggle,
}: Readonly<{
  fields: readonly PreregField[];
  onToggle: (field: PreregField, on: boolean) => void;
}>) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-lg">{Copy.fieldsHeading}</legend>
      {ORDER.map((field) => (
        <SwitchRow
          key={field}
          id={`prereg-${field}`}
          label={Copy.fields[field].label}
          hint={Copy.fields[field].hint}
          checked={fields.includes(field)}
          onChange={(on) => {
            onToggle(field, on);
          }}
        />
      ))}
    </fieldset>
  );
}
