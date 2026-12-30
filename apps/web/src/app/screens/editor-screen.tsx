import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { TOPIC_ICONS } from './topic-icons';
import { Button } from '@/components/ui/button';
import { ActionBar } from '@/components/ui/action-bar';
import { Collapse } from '@/components/ui/collapse';
import { CommonCopy } from '../setup/setup-copy';
import { EditorCopy } from '../clinic/clinic-copy';
import { AskChat } from '../config-chat/ask-chat';
import { BackLink } from './back-link';
import { MoreItemLink, type MoreRow } from './more-item-link';

interface EditorScreenProps {
  title: string;
  /** One short line: what this is for. */
  intro?: string;
  back: { to: string; label: string };
  children: ReactNode;
  /** The content brings its own cards (a pitch, a connection card): no wrapping card. */
  bare?: boolean;
}

/** The editor's body is one card; cards inside it flatten to soft blocks (owner, 02/12/2026). */
export const CARD_BODY =
  'grid grid-cols-[minmax(0,1fr)] gap-6 rounded-2xl bg-card p-5 shadow-card md:p-8 [&_.bg-card]:bg-muted/50 [&_.shadow-card]:shadow-none';

/**
 * A focused editor (owner, 26/11/2026): one topic, one full-width column (owner, 01/12/2026), a way back on top. Opens
 * from a settings summary and returns to it after saving. Owner, 02/12/2026: the topic's drawing beside
 * the title and the content in one card, so the page is not loose fields on the ground.
 */
export function EditorScreen(props: Readonly<EditorScreenProps>) {
  const { title, intro, back, children, bare = false } = props;
  const Icon = TOPIC_ICONS[useLocation().pathname];
  return (
    <section className="w-full px-4 pt-3 pb-16 md:px-8 md:pt-6 xl:px-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <div className="grid gap-4">
          <BackLink {...back} className="" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {Icon && (
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
                <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
              </span>
            )}
            <div className="grid flex-1 gap-1 max-md:min-w-[70%] md:min-w-0">
              <h1 className="text-xl md:text-2xl">{title}</h1>
              {intro && <p className="text-base text-muted-foreground">{intro}</p>}
            </div>
            <AskChat className="md:ml-auto" />
          </div>
        </div>
        {bare ? children : <div className={CARD_BODY}>{children}</div>}
      </div>
    </section>
  );
}

/** Progressive disclosure: the optional fields stay folded until asked for. */
export function MoreOptions({
  children,
  label = EditorCopy.moreOptions,
  flush = false,
}: Readonly<{ children: ReactNode; label?: string; flush?: boolean }>) {
  return (
    <Collapse
      className="rounded-xl border border-line-strong bg-card"
      summaryClassName="min-h-12 px-4 font-medium [&>svg]:size-4"
      summary={label}
    >
      <div className={cn('grid gap-5 border-t pt-4 pb-5 md:px-4', !flush && 'px-4')}>
        {children}
      </div>
    </Collapse>
  );
}

/** The neighbour topics of an editor, each on its own page (round 3: one task per editor). */
export function SubPages({ rows }: Readonly<{ rows: MoreRow[] }>) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl bg-card shadow-card">
      {rows.map((row) => (
        <li key={row.label}>
          <MoreItemLink row={row} />
        </li>
      ))}
    </ul>
  );
}

interface ActionsProps {
  pending: boolean;
  disabled?: boolean;
  backTo: string;
}

/** The one "Salvar" of an editor on the right, "Voltar" on the left (ActionBar). */
export function EditorActions({ pending, disabled = false, backTo }: Readonly<ActionsProps>) {
  return (
    <ActionBar
      className="pt-2"
      start={
        <Button asChild variant="ghost" size="lg">
          <Link to={backTo}>{EditorCopy.back}</Link>
        </Button>
      }
      end={
        <Button
          type="submit"
          size="lg"
          pending={pending}
          disabled={disabled}
          className="sm:min-w-40"
        >
          {CommonCopy.save}
        </Button>
      }
    />
  );
}
