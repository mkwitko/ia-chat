import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { RiseBlock } from '../screens/rise';

interface NoticeCardProps {
  icon: LucideIcon;
  title?: string;
  body?: string;
  /** Position on the screen, for the rise-in stagger. */
  index: number;
  className?: string;
  children?: ReactNode;
}

/** One notice: its drawing in a jade tile, what it is, then its controls. */
export function NoticeCard(props: Readonly<NoticeCardProps>) {
  const { icon: Icon, title, body, index, className, children } = props;
  return (
    <RiseBlock
      index={index}
      className={cn(
        'grid content-start gap-4 rounded-2xl bg-card p-5 shadow-card md:p-6',
        className,
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-jade-soft text-jade-ink">
        <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />
      </span>
      {title && (
        <div className="grid gap-1">
          <h3 className="text-base font-semibold">{title}</h3>
          {body && <p className="text-sm text-pretty text-muted-foreground">{body}</p>}
        </div>
      )}
      {children}
    </RiseBlock>
  );
}

/** A group of notices with its own title: "Para você", "Para seus clientes". */
export function NoticeGroup({
  title,
  hint,
  children,
}: Readonly<{ title: string; hint: string; children: ReactNode }>) {
  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-lg">{title}</h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{children}</div>
    </section>
  );
}

/** WhatsApp shows *this* in bold. */
const BOLD = /(\*[^*\n]+\*)/;
const MARK = '*';

/** What the patient reads, drawn as the assistant's WhatsApp bubble. */
export function MessagePreview({ label, text }: Readonly<{ label: string; text: string }>) {
  return (
    <figure className="grid gap-1.5">
      <figcaption className="text-xs font-medium text-muted-foreground">{label}</figcaption>
      <blockquote className="max-w-md rounded-2xl rounded-tr-md bg-jade-soft px-4 py-3 text-sm text-pretty whitespace-pre-line">
        {text
          .split(BOLD)
          .map((part) =>
            BOLD.test(part) ? <strong key={part}>{part.replaceAll(MARK, '')}</strong> : part,
          )}
      </blockquote>
    </figure>
  );
}
