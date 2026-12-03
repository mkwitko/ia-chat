import { X, Tag, StickyNote } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Section } from '../screens/section';
import { feedback } from '../setup/feedback';
import { AreaField, TextField } from '../setup/fields';
import { CrmCopy as Copy } from './crm-copy';
import { useSaveCrm } from './customers-api';
import type { CustomerDetail } from './customers-types';

// Mirrors CRM_* in packages/core/src/growth/crm.ts (H-58); the API enforces them.
const MAX_TAGS = 10;
const TAG_MAX_LENGTH = 30;
const NOTES_MAX_LENGTH = 2000;
const NOTES_ROWS = 4;

/** Tags (saved with each tap) and the private note (saved with its button). */
export function CrmSections({ customer }: Readonly<{ customer: CustomerDetail }>) {
  return (
    <>
      <TagsSection customerId={customer.id} tags={customer.tags} />
      <NotesSection customerId={customer.id} notes={customer.notes ?? ''} />
    </>
  );
}

function TagsSection({ customerId, tags }: Readonly<{ customerId: string; tags: string[] }>) {
  const save = useSaveCrm(customerId);
  const write = (next: string[]) => {
    save.mutate({ tags: next }, { onError: feedback.onError });
  };
  return (
    <Section icon={Tag} title={Copy.tagsHeading}>
      <div className="grid gap-3 px-4 md:px-0">
        <p className="text-sm text-muted-foreground">{Copy.tagsHint}</p>
        {tags.length === 0 && <p className="text-sm">{Copy.tagsEmpty}</p>}
        <ul className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li key={tag}>
              <button
                type="button"
                aria-label={Copy.tagRemove(tag)}
                disabled={save.isPending}
                className="flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-semibold"
                onClick={() => {
                  write(tags.filter((own) => own !== tag));
                }}
              >
                {tag}
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <AddTag
          tags={tags}
          pending={save.isPending}
          onAdd={(tag) => {
            write([...tags, tag]);
          }}
        />
      </div>
    </Section>
  );
}

function AddTag({
  tags,
  pending,
  onAdd,
}: Readonly<{ tags: string[]; pending: boolean; onAdd: (tag: string) => void }>) {
  const [draft, setDraft] = useState('');
  const full = tags.length >= MAX_TAGS;
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.trim()) onAdd(draft);
        setDraft('');
      }}
    >
      <TextField
        id="customer-tag"
        label={Copy.tagLabel}
        value={draft}
        maxLength={TAG_MAX_LENGTH}
        disabled={full}
        {...(full ? { hint: Copy.tagsFull } : {})}
        onChange={setDraft}
      />
      <Button type="submit" variant="outline" disabled={full || pending}>
        {Copy.tagAdd}
      </Button>
    </form>
  );
}

function NotesSection({ customerId, notes }: Readonly<{ customerId: string; notes: string }>) {
  const save = useSaveCrm(customerId);
  const [text, setText] = useState(notes);
  return (
    <Section icon={StickyNote} title={Copy.notesHeading}>
      <form
        className="grid gap-3 px-4 md:px-0"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            { notes: text },
            { onSuccess: () => toast.success(Copy.notesSaved), onError: feedback.onError },
          );
        }}
      >
        <AreaField
          id="customer-notes"
          label={Copy.notesLabel}
          hint={Copy.notesHint}
          value={text}
          maxLength={NOTES_MAX_LENGTH}
          rows={NOTES_ROWS}
          onChange={setText}
        />
        <Button type="submit" variant="outline" pending={save.isPending}>
          {Copy.notesSave}
        </Button>
      </form>
    </Section>
  );
}
