import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Titled block of a screen; children bring their own side padding. */
export function Section({
  title,
  children,
  className,
  icon: Icon,
}: Readonly<{ title: string; children: ReactNode; className?: string; icon?: LucideIcon }>) {
  return (
    <section className={className}>
      <h2 className="flex items-center gap-3 px-4 pt-6 pb-3 text-lg md:px-0">
        {Icon && (
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-jade-soft text-jade-ink">
            <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
        )}
        {title}
      </h2>
      {children}
    </section>
  );
}

/** White list with dividers, edge to edge on the phone. */
export function CardList({ children }: Readonly<{ children: ReactNode }>) {
  return <ul className="divide-y overflow-hidden panel">{children}</ul>;
}

/** Quiet explanatory line. */
export function Note({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="px-4 pb-2 text-sm text-muted-foreground md:px-0">{children}</p>;
}
