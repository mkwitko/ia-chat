import { FileText, FileType, Globe, ShieldAlert, StickyNote, Trash2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { confirmRemove } from '@/components/ui/confirm-dialog';
import { dateFormat, formatNumber } from '@/i18n/locale';
import { notifyError } from '@/lib/notify';
import { EmptyArt, EmptyArtDrawing } from '../screens/empty-art';
import { RiseItem } from '../screens/rise';
import { MaterialAdd } from './material-add';
import { SourceKind, useRemoveSource, useSources, type MaterialSource } from './material-api';
import { MaterialCopy as Copy } from './material-copy';
import { MaterialDrafts } from './material-drafts';

const ICON: Readonly<Record<SourceKind, LucideIcon>> = {
  [SourceKind.pdf]: FileText,
  [SourceKind.docx]: FileType,
  [SourceKind.text]: StickyNote,
  [SourceKind.site]: Globe,
};
const KB = 1024;
const DATE = dateFormat({ day: '2-digit', month: 'short', year: 'numeric' });
const ONE_DECIMAL = 10;

/** "820 KB", "1,4 MB": what the card shows next to the type. */
export function sizeLabel(bytes: number): string {
  if (bytes < KB * KB) return `${String(Math.max(1, Math.round(bytes / KB)))} KB`;
  return `${formatNumber(Math.round((bytes / KB / KB) * ONE_DECIMAL) / ONE_DECIMAL)} MB`;
}

/** H-78: the professional's own documents, texts and site pages, and the drafts made from them. */
export function MaterialSection() {
  const sources = useSources();
  const list = sources.data?.sources ?? [];
  return (
    <section className="grid gap-5 rounded-2xl bg-card p-5 shadow-card md:p-8">
      <header className="grid justify-items-center gap-2 text-center sm:flex sm:items-center sm:gap-6 sm:text-left">
        <EmptyArtDrawing art={EmptyArt.material} />
        <div className="grid gap-1">
          <h2 className="text-xl">{Copy.title}</h2>
          <p className="max-w-xl text-pretty text-muted-foreground">{Copy.why}</p>
        </div>
      </header>
      <p className="flex gap-2 rounded-xl bg-attention-soft p-4 text-sm text-pretty">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {Copy.privacy}
      </p>
      <MaterialAdd />
      {sources.isSuccess && list.length === 0 && (
        <p className="text-center text-muted-foreground">{Copy.empty}</p>
      )}
      {list.length > 0 && (
        <ul className="grid items-start gap-3 md:grid-cols-2">
          {list.map((source, index) => (
            <RiseItem key={source.id} index={index}>
              <SourceCard source={source} />
            </RiseItem>
          ))}
        </ul>
      )}
      {list.length > 0 && <MaterialDrafts />}
    </section>
  );
}

function SourceCard({ source }: Readonly<{ source: MaterialSource }>) {
  const remove = useRemoveSource();
  const Icon = ICON[source.kind];
  const date = DATE.format(new Date(source.createdAt));
  return (
    <div className="flex h-full gap-4 rounded-xl border p-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="line-clamp-2 font-semibold break-words" title={source.name}>
          {source.name}
        </p>
        <p className="text-sm text-muted-foreground">
          {Copy.kind[source.kind]} · {sizeLabel(source.sizeBytes)} · {date}
        </p>
        <p className="text-sm">{Copy.questions(source.questions)}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`${Copy.remove}: ${source.name}`}
        onClick={() => {
          confirmRemove(Copy.removeConfirm, remove.mutate, source.id, {
            onSuccess: () => toast.success(Copy.removed),
            onError: () => notifyError(Copy.error(undefined)),
          });
        }}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </div>
  );
}
