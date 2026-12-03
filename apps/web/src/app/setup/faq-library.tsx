import { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { useOnboarding } from '../onboarding/onboarding-api';
import { specialtyGroup } from '../assistant/specialty-group';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { RiseItem } from '../screens/rise';
import { LibraryCopy as Copy } from './faq-library-copy';
import { libraryOf, type LibraryItem } from './faq-library-data';
import { KnowledgeForm } from './knowledge-form';
import { useCreateKnowledge, useGenerateQuestions, type KnowledgeItem } from './setup-api';
import { NEW_ITEM, useEditing } from './use-editing';

const VISIBLE = 4;
const NOT_WORD = /[^\p{L}\p{N}]+/gu;
const norm = (text: string) => text.toLocaleLowerCase().replace(NOT_WORD, '');

/** H-74: ready questions of the owner's area, minus what is already in the base. */
export function FaqLibrary({ base }: Readonly<{ base: KnowledgeItem[] }>) {
  const onboarding = useOnboarding();
  const generate = useGenerateQuestions();
  const [showAll, setShowAll] = useState(false);
  const known = new Set(base.map((item) => norm(item.question)));
  const fresh = (items: LibraryItem[]) => items.filter((item) => !known.has(norm(item.question)));
  const ready = fresh(libraryOf(specialtyGroup(onboarding.data?.specialty)));
  const generated = fresh(generate.data?.items ?? []);
  const shown = showAll ? ready : ready.slice(0, VISIBLE);
  return (
    <section className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-8">
      <LibraryHeader />
      {ready.length === 0 && <p className="text-muted-foreground">{Copy.allAdded}</p>}
      <LibraryList items={shown} />
      {ready.length > VISIBLE && (
        <Button
          type="button"
          variant="ghost"
          className="justify-self-start"
          onClick={() => {
            setShowAll(!showAll);
          }}
        >
          {showAll ? Copy.less : Copy.more(ready.length - VISIBLE)}
        </Button>
      )}
      <Generate generate={generate} />
      {generated.length > 0 && (
        <div className="grid gap-3">
          <h3 className="font-semibold">{Copy.generated}</h3>
          <LibraryList items={generated} />
        </div>
      )}
    </section>
  );
}

function LibraryHeader() {
  return (
    <header className="grid justify-items-center gap-2 text-center sm:flex sm:items-center sm:gap-6 sm:text-left">
      <EmptyArtDrawing art={EmptyArt.library} />
      <div className="grid gap-1">
        <h2 className="text-xl">{Copy.title}</h2>
        <p className="max-w-xl text-pretty text-muted-foreground">{Copy.why}</p>
      </div>
    </header>
  );
}

function LibraryList({ items }: Readonly<{ items: LibraryItem[] }>) {
  if (items.length === 0) return null;
  return (
    <ul className="grid items-start gap-3 lg:grid-cols-2">
      {items.map((item, index) => (
        <RiseItem key={item.question} index={index}>
          <LibraryRow item={item} />
        </RiseItem>
      ))}
    </ul>
  );
}

/** One tap opens the answer to edit; saving adds it to the base and it leaves the list. */
function LibraryRow({ item }: Readonly<{ item: LibraryItem }>) {
  const edit = useEditing();
  const create = useCreateKnowledge();
  if (edit.editing)
    return (
      <KnowledgeForm
        initial={item}
        pending={create.isPending}
        saveLabel={Copy.addToBase}
        onCancel={edit.close}
        onSubmit={(body) => {
          create.mutate(body, edit.done);
        }}
      />
    );
  return (
    <div className="grid gap-2 rounded-xl border border-dashed p-4">
      <p className="font-semibold">{item.question}</p>
      <p className="line-clamp-2 text-sm text-muted-foreground">{item.answer}</p>
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={() => {
          edit.open(NEW_ITEM);
        }}
      >
        <Plus aria-hidden="true" />
        {Copy.add}
      </Button>
    </div>
  );
}

function Generate({ generate }: Readonly<{ generate: ReturnType<typeof useGenerateQuestions> }>) {
  return (
    <div className="grid justify-items-start gap-2 border-t pt-5">
      <Button
        type="button"
        variant="outline"
        pending={generate.isPending}
        onClick={() => {
          generate.mutate(undefined, { onError: () => notifyError(Copy.generateFailed) });
        }}
      >
        <Sparkles aria-hidden="true" />
        {Copy.generate}
      </Button>
      <p className="text-sm text-muted-foreground">{Copy.generateHint}</p>
      {generate.data?.items.length === 0 && (
        <p role="status" className="text-sm">
          {Copy.generateNone}
        </p>
      )}
    </div>
  );
}
