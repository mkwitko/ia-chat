import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CardSkeleton } from '@/components/ui/skeleton';
import { LoadError } from '../../inbox/query-states';
import { TemplateCopy as Copy } from './template-copy';
import { FieldView } from './template-field';
import { isReady, shownFields, valuesOf, withValue } from './template-model';
import { FieldKind, type Field, type Template, type Values } from './template-types';
import { useChatOptions, type ChatOptions } from './templates-api';
import { usePreview } from './use-preview';

/** H-291: the few questions of one template; "Ver como fica" puts the card in the conversation. */
export function TemplateForm({
  template,
  onDone,
}: Readonly<{ template: Template; onDone: () => void }>) {
  const options = useChatOptions(template.fields.some((field) => field.kind === FieldKind.person));
  // A refetch in the background must not move the fields under the owner's hands.
  if (options.isPending || !options.isFetchedAfterMount) return <CardSkeleton />;
  if (!options.data)
    return <LoadError message={Copy.loadFailed} onRetry={() => void options.refetch()} />;
  const empty = template.empty?.(options.data);
  if (empty) return <p className="text-pretty text-muted-foreground">{empty}</p>;
  return <Fields template={template} options={options.data} onDone={onDone} />;
}

const everyone = () => true;
const slotsOf = (field: Field, options: ChatOptions, values: Values) => {
  const search = field.slots?.(options, values);
  return search && { ...search, timezone: options.timezone };
};

interface FieldsProps {
  template: Template;
  options: ChatOptions;
  onDone: () => void;
}

function Fields({ template, options, onDone }: Readonly<FieldsProps>) {
  const [typed, setTyped] = useState<Values>({});
  const values = valuesOf(template, typed, options);
  const { send, refused, pending } = usePreview(template, onDone);
  const wrong = template.problem?.(values, options) ?? refused;
  return (
    <form
      className="grid gap-5"
      aria-label={template.label}
      onSubmit={(event) => {
        event.preventDefault();
        send(template.build(values, options));
      }}
    >
      {shownFields(template, values, options).map((field) => (
        <FieldView
          key={field.id}
          field={field}
          value={values[field.id] ?? ''}
          choices={field.choices?.(options, values) ?? []}
          names={field.names?.(options, values) ?? []}
          people={options.clients.filter(field.people ?? everyone)}
          slots={slotsOf(field, options, values)}
          onChange={(value) => {
            setTyped(withValue(template, typed, [field, value]));
          }}
        />
      ))}
      <p role="status" className="text-sm font-medium text-danger empty:hidden">
        {wrong}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" pending={pending} disabled={!isReady(template, values, options)}>
          {Copy.seeCard}
        </Button>
        <p className="text-sm text-muted-foreground">{Copy.noAi}</p>
      </div>
    </form>
  );
}
