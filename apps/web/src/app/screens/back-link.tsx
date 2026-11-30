import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/** One look for every way back: settings pages, editors, the setup exit (same place, same size). */
export const BACK_LINK_CLASS =
  'flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground';

/** Back to the parent screen ("Mais", "Assistente"), 44 px tall, always above the title. */
export function BackLink({
  to,
  label,
  className,
}: Readonly<{ to: string; label: string; className?: string }>) {
  return (
    <Link to={to} className={cn(BACK_LINK_CLASS, className ?? 'mt-3 -mb-3 px-4 md:px-0')}>
      <ChevronLeft className="size-4" aria-hidden="true" />
      {label}
    </Link>
  );
}
