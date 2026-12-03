import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { EmptyArtDrawing, type EmptyArt } from './empty-art';

interface EmptyStateProps {
  title: string;
  body: string;
  /** The next step (RN-53): a link or button. */
  action?: ReactNode;
  /** A faint picture of what will show up here, drawn by each screen in its own shape. */
  preview?: ReactNode;
  /** The drawing over the title (owner, 02/12/2026: every empty state has one). */
  art: EmptyArt;
}

/**
 * RN-53: an empty screen says what will show up here and what to do first. Owner, 02/12/2026: a
 * card the full width of the page, everything centred under a drawing, never pushed to the left.
 */
export function EmptyState({ title, body, action, preview, art }: Readonly<EmptyStateProps>) {
  return (
    <div className="panel grid justify-items-center gap-8 rounded-2xl bg-card px-6 py-10 text-center shadow-card md:px-10 md:py-14">
      <div className="grid max-w-md justify-items-center gap-3">
        <EmptyArtDrawing art={art} />
        <h2 className="pt-2 text-xl">{title}</h2>
        <p className="text-pretty text-muted-foreground">{body}</p>
        {action && <div className="pt-3">{action}</div>}
      </div>
      {preview && (
        <div aria-hidden="true" className="w-full max-w-xl text-left">
          {preview}
        </div>
      )}
    </div>
  );
}

/** Ghost rows shaped like the list that will fill this space (conversations, clients). */
export function GhostRows({ rows, withAvatar }: Readonly<{ rows: number; withAvatar: boolean }>) {
  return (
    <ul className="divide-y divide-dashed rounded-xl border border-dashed">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="flex items-center gap-3 px-4 py-3 opacity-70">
          {withAvatar && <span className="size-10 shrink-0 rounded-full bg-muted" />}
          <span className="grid flex-1 gap-2">
            <span className="h-2.5 w-1/3 rounded-full bg-muted" />
            <span className="h-2 w-2/3 rounded-full bg-muted" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A short empty state: icon tile, one line, the next action. Centred, full width. */
export function IconEmptyState({
  icon: Icon,
  title,
  action,
}: Readonly<{ icon: LucideIcon; title: string; action?: ReactNode }>) {
  return (
    <div className="panel grid justify-items-center gap-3 rounded-2xl bg-card px-6 py-10 text-center shadow-card">
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="max-w-md text-pretty text-muted-foreground">{title}</p>
      {action}
    </div>
  );
}
