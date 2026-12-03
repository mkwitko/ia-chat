import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { notifyError } from '@/lib/notify';
import { RiseItem } from '../screens/rise';
import { feedback } from './feedback';
import { KnowledgeForm } from './knowledge-form';
import { SOURCES_PATH, useGenerateFromMaterial, type MaterialDraft } from './material-api';
import { MaterialCopy as Copy } from './material-copy';
import { useCreateKnowledge, type KnowledgeInput } from './setup-api';

interface Keyed extends MaterialDraft {
  key: string;
}

/** Saves one draft to the base and refreshes the cards' question count. */
function useApprove() {
  const create = useCreateKnowledge();
  const client = useQueryClient();
  return {
    pending: create.isPending,
    approve: async ({ question, answer, documentId }: MaterialDraft) => {
      await create.mutateAsync(
        documentId ? { question, answer, documentId } : { question, answer },
      );
      await client.invalidateQueries({ queryKey: [SOURCES_PATH] });
    },
  };
}

/** H-78: drafts from the owner's material; nothing is saved until each one is approved. */
export function MaterialDrafts() {
  const [drafts, setDrafts] = useState<Keyed[]>([]);
  return (
    <div className="grid gap-4 border-t pt-5">
      <GenerateBar onDrafts={setDrafts} />
      {drafts.length > 0 && <DraftList drafts={drafts} setDrafts={setDrafts} />}
    </div>
  );
}

function GenerateBar({ onDrafts }: Readonly<{ onDrafts: (drafts: Keyed[]) => void }>) {
  const generate = useGenerateFromMaterial();
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        type="button"
        variant="outline"
        pending={generate.isPending}
        onClick={() => {
          generate.mutate(undefined, {
            onSuccess: ({ items }) => {
              onDrafts(
                items.map((item, index) => ({ ...item, key: `${String(index)}-${item.question}` })),
              );
            },
            onError: () => notifyError(Copy.generateFailed),
          });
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

interface DraftListProps {
  drafts: Keyed[];
  setDrafts: (update: (current: Keyed[]) => Keyed[]) => void;
}

function DraftList({ drafts, setDrafts }: Readonly<DraftListProps>) {
  const { approve, pending } = useApprove();
  const drop = (key: string) => {
    setDrafts((current) => current.filter((draft) => draft.key !== key));
  };
  const approveOne = async (draft: Keyed) => {
    await approve(draft);
    drop(draft.key);
  };
  const approveAll = async () => {
    for (const draft of drafts) await approveOne(draft);
  };
  return (
    <div className="grid gap-3">
      <DraftsHeader
        count={drafts.length}
        pending={pending}
        onApproveAll={() => {
          approveAll().then(feedback.onSuccess, feedback.onError);
        }}
      />
      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {drafts.map((draft, index) => (
          <RiseItem key={draft.key} index={index}>
            <DraftRow
              draft={draft}
              pending={pending}
              onApprove={(body) => approveOne({ ...draft, ...body })}
              onDiscard={() => {
                drop(draft.key);
              }}
            />
          </RiseItem>
        ))}
      </ul>
    </div>
  );
}

interface DraftRowProps {
  draft: Keyed;
  pending: boolean;
  onApprove: (body: KnowledgeInput) => Promise<void>;
  onDiscard: () => void;
}

function DraftRow({ draft, pending, onApprove, onDiscard }: Readonly<DraftRowProps>) {
  const [editing, setEditing] = useState(false);
  const approve = (body: KnowledgeInput) => {
    onApprove(body).then(feedback.onSuccess, feedback.onError);
  };
  if (editing)
    return (
      <KnowledgeForm
        initial={draft}
        pending={pending}
        saveLabel={Copy.approve}
        onCancel={() => {
          setEditing(false);
        }}
        onSubmit={approve}
      />
    );
  return (
    <div className="grid gap-2 rounded-xl border border-dashed p-4">
      <p className="font-semibold">{draft.question}</p>
      <p className="text-sm whitespace-pre-line text-muted-foreground">{draft.answer}</p>
      <DraftActions
        pending={pending}
        onApprove={() => {
          approve(draft);
        }}
        onEdit={() => {
          setEditing(true);
        }}
        onDiscard={onDiscard}
      />
    </div>
  );
}

interface DraftActionsProps {
  pending: boolean;
  onApprove: () => void;
  onEdit: () => void;
  onDiscard: () => void;
}

function DraftActions({ pending, onApprove, onEdit, onDiscard }: Readonly<DraftActionsProps>) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" pending={pending} onClick={onApprove}>
        {Copy.approve}
      </Button>
      <Button type="button" variant="outline" onClick={onEdit}>
        {Copy.edit}
      </Button>
      <Button type="button" variant="ghost" onClick={onDiscard}>
        {Copy.discard}
      </Button>
    </div>
  );
}

function DraftsHeader({
  count,
  pending,
  onApproveAll,
}: Readonly<{ count: number; pending: boolean; onApproveAll: () => void }>) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{Copy.drafts}</h3>
      <Button type="button" pending={pending} onClick={onApproveAll}>
        <Check aria-hidden="true" />
        {Copy.approveAll(count)}
      </Button>
    </div>
  );
}
